# 🧪 測試指南：VS Code Extension UI 整合與 AGENTS.md 動態注入

## 📖 概念澄清：兩個獨立的系統

### 系統 A：靜態 Copilot Slash Commands (`/cp.XXX`)
- **目的**：快速觸發預定義的指令
- **實現**：讀取 `.github/prompts/cp.{id}.prompt.md` 檔案
- **執行**：由 GitHub Copilot 直接讀取靜態檔案
- **修改方式**：編輯 `.github/prompts/` 目錄下的 `.prompt.md` 檔案

**範例**：
```
用戶輸入: /cp.write_report
Copilot 讀取: .github/prompts/cp.write_report.prompt.md
Copilot 執行: 檔案內容定義的指令流程
```

### 系統 B：動態 AGENTS.md 注入（本專案核心）
- **目的**：Just-In-Time (JIT) 動態生成執行指令
- **實現**：Python CLI → Jinja2 Template → AGENTS.md
- **執行**：由 Capability Engine 動態更新
- **修改方式**：透過 CLI 指令或 VS Code Extension UI

**範例**：
```
CLI 指令: uv run python -m src.capability_engine.infrastructure.cli start --capability-id write-report --execution-id exec-001 --inputs '{"query":"AI"}'
引擎動作: 讀取 capability 定義 → 解析當前節點 → 生成 Jinja2 模板 → 寫入 AGENTS.md
Copilot 讀取: AGENTS.md（自動注入到 context）
```

---

## 🎯 測試目標

1. **CLI 層測試**：驗證 Python 引擎正確執行
2. **Bridge 層測試**：驗證 TypeScript 正確調用 Python
3. **UI 層測試**：驗證 Extension UI 操作完整流程
4. **AGENTS.md 測試**：驗證動態注入機制

---

## 🔧 測試方法 1：CLI 層測試（直接測試 Python 引擎）

### 步驟 1：啟動一個能力執行

```bash
uv run python -m src.capability_engine.infrastructure.cli start \
  --capability-id abstract-capability \
  --execution-id test-cli-1 \
  --inputs '{"query":"test","pmids":["123"]}'
```

**預期輸出**：
```json
{"success": true, "execution_id": "test-cli-1", "status": "running"}
```

**驗證點**：
- ✅ 指令執行成功
- ✅ 返回 JSON 格式的結果
- ✅ execution_id 正確

### 步驟 2：檢查 AGENTS.md 是否更新

```bash
cat AGENTS.md
```

**預期內容**（範例）：
```markdown
# 🤖 當前任務指令 (由 CCM 自動生成)

## 📍 當前進度
- **能力**: Abstract Capability (abstract-capability)
- **階段**: search
- **狀態**: running

## 📝 任務背景
測試執行

## 📥 輸入數據
- `query`: test
- `pmids`: ['123']

## ⚙️ 執行指令
請執行 'literature-search' skill...
```

**驗證點**：
- ✅ AGENTS.md 檔案存在
- ✅ 內容包含當前執行狀態
- ✅ 輸入數據正確顯示
- ✅ 執行指令清晰

### 步驟 3：完成當前步驟

```bash
uv run python -m src.capability_engine.infrastructure.cli complete \
  --execution-id test-cli-1 \
  --outputs '{"articles":[{"pmid":"123","title":"Test"}]}'
```

**預期輸出**：
```json
{"success": true, "execution_id": "test-cli-1", "status": "running"}
```

### 步驟 4：檢查狀態

```bash
uv run python -m src.capability_engine.infrastructure.cli status \
  --execution-id test-cli-1
```

**預期輸出**：
```json
{
  "success": true,
  "state": {
    "execution_id": "test-cli-1",
    "capability_id": "abstract-capability",
    "current_node": "filter",
    "status": "running",
    "variables": {...}
  }
}
```

### 步驟 5：驗證 Checkpoint

```bash
cat memory-bank/checkpoints/test-cli-1.json
```

**預期內容**：
```json
{
  "execution_id": "test-cli-1",
  "capability_id": "abstract-capability",
  "current_node": "filter",
  "status": "running",
  "variables": {...},
  "history": [...]
}
```

---

## 🌉 測試方法 2：Bridge 層測試（TypeScript ↔ Python）

### 前置準備

確保已安裝依賴：
```bash
cd extension
npm install
```

### 步驟 1：啟動 Extension Development Host

1. 在 VS Code 中開啟 `extension/` 資料夾
2. 按 `F5` 或執行 "Run Extension" 偵錯配置
3. 新的 VS Code 視窗會開啟（Extension Development Host）

### 步驟 2：測試 Bridge 調用

在 Extension Development Host 的終端機執行：

```typescript
// 可以在 extension/src/test/bridge.test.ts 建立測試檔案
import { CapabilityEngineBridge } from '../services/CapabilityEngineBridge';

const bridge = new CapabilityEngineBridge(
  outputChannel,  // VS Code Output Channel
  workspaceRoot   // 專案根目錄
);

// 測試啟動能力
const result = await bridge.runCliCommand(
  'start',
  '--capability-id', 'abstract-capability',
  '--execution-id', 'test-bridge-1',
  '--inputs', '{"query":"test"}'
);

console.log('Bridge Result:', result);
```

### 步驟 3：檢查 Output Channel

在 Extension Development Host 中：
1. 開啟 Output 面板（Ctrl+Shift+U）
2. 選擇 "Capability Engine" 頻道
3. 查看 Python CLI 的執行日誌

**預期日誌**：
```
[Capability Engine] Executing: uv run python -m src.capability_engine.infrastructure.cli start ...
[Capability Engine] Output: {"success": true, "execution_id": "test-bridge-1", "status": "running"}
```

---

## 🖥️ 測試方法 3：UI 層測試（完整 Extension 流程）

### 前置準備

確保 Extension 已編譯：
```bash
cd extension
npm run compile
```

### 步驟 1：啟動 Extension Development Host

按 `F5` 啟動偵錯模式

### 步驟 2：使用 Command Palette

在 Extension Development Host 中：
1. 按 `Ctrl+Shift+P` 開啟 Command Palette
2. 輸入 "Capability" 查看可用指令

**可用指令**：
- `Capability: Start Execution` - 啟動能力執行
- `Capability: Complete Step` - 完成當前步驟
- `Capability: Check Status` - 檢查執行狀態
- `Capability: Validate Graph` - 驗證 Graph 結構
- `Capability: Show Metrics` - 顯示複雜度指標

### 步驟 3：測試 TreeView

1. 開啟 "Capability Explorer" 側邊欄
2. 展開 Capability 列表
3. 右鍵點擊 "abstract-capability"
4. 選擇 "Start Execution"

**預期行為**：
- 彈出輸入框要求填寫 execution_id
- 彈出輸入框要求填寫 inputs (JSON)
- 顯示成功通知
- AGENTS.md 自動更新

### 步驟 4：監控 AGENTS.md 變化

在 Extension Development Host 中：
1. 開啟 AGENTS.md 檔案
2. 觀察內容是否隨著執行自動更新
3. 每次執行 CLI 指令後應該看到新的狀態

---

## 📄 測試方法 4：AGENTS.md 動態注入驗證

### 測試場景：驗證 Jinja2 模板渲染

#### 步驟 1：檢查模板檔案

```bash
# 確認模板存在
ls -la src/capability_engine/compiler/templates/

# 預期檔案
# - agents.jinja2
# - step_instructions.jinja2
```

#### 步驟 2：啟動執行並觀察 AGENTS.md

```bash
# 啟動執行
uv run python -m src.capability_engine.infrastructure.cli start \
  --capability-id abstract-capability \
  --execution-id test-injection-1 \
  --inputs '{"query":"AI healthcare","pmids":[]}'

# 立即查看 AGENTS.md
cat AGENTS.md
```

**檢查清單**：
- [ ] AGENTS.md 檔案已更新
- [ ] 包含 `execution_id: test-injection-1`
- [ ] 包含當前節點資訊
- [ ] 包含輸入數據
- [ ] 包含 Skill 執行指令

#### 步驟 3：完成步驟並驗證狀態轉換

```bash
# 完成當前步驟
uv run python -m src.capability_engine.infrastructure.cli complete \
  --execution-id test-injection-1 \
  --outputs '{"articles":[{"pmid":"12345","title":"AI in Healthcare"}]}'

# 再次查看 AGENTS.md
cat AGENTS.md
```

**驗證點**：
- [ ] AGENTS.md 顯示新的節點（應該從 search 轉換到 filter）
- [ ] 輸出數據已傳遞到下一個節點
- [ ] 執行指令已更新

#### 步驟 4：測試迴圈節點

使用包含迴圈的 Capability：

```bash
# 假設有一個包含 loop 的 capability
uv run python -m src.capability_engine.infrastructure.cli start \
  --capability-id loop-test-capability \
  --execution-id test-loop-1 \
  --inputs '{"items":["item1","item2","item3"]}'

# 多次執行 complete 觀察迴圈行為
for i in {1..3}; do
  echo "=== Iteration $i ==="
  uv run python -m src.capability_engine.infrastructure.cli complete \
    --execution-id test-loop-1 \
    --outputs "{\"processed\":\"item$i\"}"
  cat AGENTS.md | grep "當前進度"
  sleep 2
done
```

---

## 🐛 常見問題排查

### 問題 1：AGENTS.md 沒有更新

**可能原因**：
- PromptCompiler 沒有被調用
- 模板路徑錯誤
- 權限問題

**排查步驟**：
```bash
# 檢查 CLI 是否正確調用 PromptCompiler
# 在 cli.py 中加入 debug 輸出
uv run python -c "from src.capability_engine.compiler.prompt_compiler import PromptCompiler; print('Import OK')"

# 檢查檔案權限
ls -la AGENTS.md

# 檢查模板檔案
ls -la src/capability_engine/compiler/templates/
```

### 問題 2：Bridge 調用失敗

**可能原因**：
- Python 路徑錯誤
- uv 未安裝
- 參數格式錯誤

**排查步驟**：
```bash
# 測試 uv 是否可用
which uv

# 測試 Python 模組路徑
uv run python -m src.capability_engine.infrastructure.cli --help

# 檢查 TypeScript 的 spawn 參數
# 在 CapabilityEngineBridge.ts 中加入 console.log
```

### 問題 3：Extension Development Host 無法啟動

**可能原因**：
- TypeScript 編譯錯誤
- 依賴未安裝

**排查步驟**：
```bash
cd extension

# 檢查編譯錯誤
npm run compile

# 重新安裝依賴
rm -rf node_modules
npm install

# 檢查 launch.json 配置
cat .vscode/launch.json
```

---

## ✅ 完整測試檢查清單

### CLI 層
- [ ] `start` 指令成功執行
- [ ] `complete` 指令成功執行
- [ ] `status` 指令返回正確狀態
- [ ] `validate` 指令驗證 Graph
- [ ] `metrics` 指令返回複雜度指標
- [ ] `mermaid` 指令生成圖表

### AGENTS.md 注入
- [ ] 啟動後 AGENTS.md 立即更新
- [ ] 包含正確的 execution_id
- [ ] 包含當前節點資訊
- [ ] 包含輸入/輸出數據
- [ ] 狀態轉換正確反映
- [ ] 迴圈節點正確處理

### Bridge 層
- [ ] TypeScript 成功調用 Python CLI
- [ ] 參數正確傳遞
- [ ] 返回值正確解析
- [ ] 錯誤處理正常

### UI 層
- [ ] Command Palette 指令可用
- [ ] TreeView 正確顯示 Capabilities
- [ ] 右鍵選單可用
- [ ] 輸入框正確彈出
- [ ] 成功/錯誤通知正常

### Checkpoint 系統
- [ ] 執行後生成 checkpoint 檔案
- [ ] Checkpoint 包含完整狀態
- [ ] 可以從 checkpoint 恢復

---

## 📚 相關檔案

- **CLI 實現**: `src/capability_engine/infrastructure/cli.py`
- **PromptCompiler**: `src/capability_engine/compiler/prompt_compiler.py`
- **TypeScript Bridge**: `extension/src/services/CapabilityEngineBridge.ts`
- **模板檔案**: `src/capability_engine/compiler/templates/`
- **Copilot Prompts**: `.github/prompts/cp.*.prompt.md`
- **E2E 測試**: `tests/test_e2e_engine.py`

---

## 🎓 最佳實踐

1. **先測 CLI，再測 UI**：確保底層邏輯正確
2. **使用唯一的 execution_id**：避免狀態衝突
3. **檢查 AGENTS.md**：每次操作後驗證
4. **使用 Output Channel**：查看詳細日誌
5. **保留 Checkpoint**：方便除錯和恢復

---

## 🔄 持續整合測試

建議在 CI/CD 中加入以下測試：

```yaml
# .github/workflows/test.yml
- name: Test CLI
  run: |
    uv run pytest tests/test_e2e_engine.py
    
- name: Test AGENTS.md Injection
  run: |
    uv run python -m src.capability_engine.infrastructure.cli start \
      --capability-id abstract-capability \
      --execution-id ci-test-1 \
      --inputs '{"query":"test"}'
    test -f AGENTS.md || exit 1
    grep "ci-test-1" AGENTS.md || exit 1
```

---

## 📞 需要幫助？

如果測試過程中遇到問題：
1. 檢查 `AGENTS.md` 內容
2. 查看 `memory-bank/checkpoints/` 下的檔案
3. 檢查 VS Code Output Channel 的 "Capability Engine" 頻道
4. 執行 `uv run pytest tests/test_e2e_engine.py -v` 查看詳細測試輸出

