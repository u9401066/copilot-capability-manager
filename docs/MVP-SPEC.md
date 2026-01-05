# Copilot Capability Manager - MVP 規格書

> **版本**: 0.1.0 (MVP)  
> **日期**: 2026-01-05  
> **狀態**: Draft

---

## 📋 Executive Summary

### 我們在解決什麼問題？

當 AI Agent (如 GitHub Copilot) 需要處理 **200+ Skills** 和 **200+ Tools** 時，傳統的「寫死 Prompt」方式會崩潰：

1. **Context Window 爆炸** - 無法把 200 個 Skill 說明塞進 Prompt
2. **語義模糊** - Agent 不知道何時該用哪個 Skill
3. **狀態遺失** - 長任務中斷後無法恢復
4. **人工維護成本** - 用戶不可能反覆調整大量 Prompt

### 我們的解決方案

**Capability Control Plane** - 一個「能力控制平面」，負責：

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                      │
│   用戶意圖 ──► 能力匹配 ──► 動態 Prompt 編譯 ──► Agent 執行         │
│                                                                      │
│   關鍵：我們不執行，我們編譯成 Prompt 讓 Agent 執行                  │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🎯 設計原則

### 原則 1：Agent 外層作業 (Out-of-Agent)

```
我們的軟體 ══════════════► Agent (Copilot)
           純文字 Prompt
           (唯一通道)
```

- 我們**不能**直接執行 Tool
- 我們**只能**生成 Markdown 文字
- Agent 是**黑盒**，讀取我們生成的指令

### 原則 2：編譯而非執行 (Compile, Don't Execute)

```
Capability Graph ──► Prompt Compiler ──► AGENTS.md / .prompt.md
    (結構化)              (轉換)            (純文字)
```

### 原則 3：漸進式揭露 (Progressive Disclosure)

```
200 個 Skills 不會一次全部載入
        ↓
根據當前 Capability 只載入相關的 5-10 個 Skill
        ↓
執行到某節點時再動態注入下一步所需的 Skill
```

### 原則 4：人在迴圈中 (Human-in-the-Loop)

```
不是全自動，而是：
- UI 顯示當前進度
- 關鍵決策點請求確認
- 可隨時暫停/修改/恢復
```

### 原則 5：Copilot Skills 載入約束 (硬約束) ⚠️ 最重要

```text
┌─────────────────────────────────────────────────────────────────────┐
│              Copilot Skills 機制 - 不可更改的約束                    │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  1. 固定路徑                                                         │
│     Copilot 只從 .claude/skills/*/SKILL.md 讀取                     │
│     我們無法改變這個位置                                             │
│                                                                      │
│  2. 全量載入                                                         │
│     Agent 啟動時會掃描所有 SKILL.md                                  │
│     我們無法「選擇性載入」某些 Skills                                │
│                                                                      │
│  3. 載入時機                                                         │
│     在對話開始時載入，對話中途無法重新載入                           │
│                                                                      │
│  4. description 觸發機制                                             │
│     YAML frontmatter 的 description 用於判斷是否「觸發」該 Skill     │
│     只有被觸發的 Skill 才會被完整參考                                │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 原則 6：解決方案 - 動態 AGENTS.md + 靜態 SKILL.md

既然 SKILL.md 位置固定且全量載入，我們採用**職責分離**策略：

```text
┌─────────────────────────────────────────────────────────────────────┐
│                     職責分離策略                                      │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  SKILL.md (靜態，用戶維護) - 「是什麼」                              │
│  ─────────────────────────────────────────                          │
│  內容：                                                              │
│  - 技能的通用說明                                                   │
│  - 可用 Tools 列表 (不變的)                                         │
│  - 輸入/輸出格式                                                    │
│  - 觸發關鍵字 (description)                                         │
│                                                                      │
│  特點：                                                              │
│  - 精簡 (< 80 行)                                                   │
│  - 不包含「當前任務」的具體內容                                     │
│  - 用戶可以安心維護，不會被程式覆蓋                                 │
│                                                                      │
│  ──────────────────────────────────────────────────────────────────  │
│                                                                      │
│  AGENTS.md (動態，編譯器維護) - 「現在怎麼用」                       │
│  ─────────────────────────────────────────────                      │
│  內容：                                                              │
│  - 當前執行的 Capability 和節點                                     │
│  - 當前步驟的具體參數                                               │
│  - 完成條件和下一步預告                                             │
│  - 引用哪個 Skill (告訴 Agent 去讀哪個)                             │
│                                                                      │
│  特點：                                                              │
│  - 每次執行 Capability 都會重新生成                                 │
│  - 包含上下文相關的具體指令                                         │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

**協作流程**：

```text
  AGENTS.md (動態生成):
  ┌────────────────────────────────────────────────────────────────┐
  │ ## 當前任務                                                     │
  │ 執行 write-report，節點：search_literature                      │
  │                                                                 │
  │ ## 請使用 literature-search 技能                                │
  │ 參數：                                                          │
  │ - query: "AI anesthesia"                                        │
  │ - limit: 20                                                     │
  │                                                                 │
  │ ## 完成條件                                                     │
  │ - 找到 >= 10 篇文獻                                             │
  │ - 包含近 3 年的文獻                                             │
  └────────────────────────────────────────────────────────────────┘
                              ↓
                     Agent 知道要用哪個 Skill
                              ↓
  SKILL.md (literature-search):
  ┌────────────────────────────────────────────────────────────────┐
  │ # 文獻搜尋                                                      │
  │ 可用 Tools:                                                     │
  │ - search_literature(query, limit, min_year)                     │
  │ - generate_search_queries(topic)                                │
  │                                                                 │
  │ 輸出格式：                                                      │
  │ - pmids: string[]                                               │
  │ - articles: Article[]                                           │
  └────────────────────────────────────────────────────────────────┘
```

### 原則 7：SKILL.md 精簡化設計

```yaml
# 理想的 SKILL.md 結構 (< 80 行)
---
name: literature-search
description: |
  Search academic literature from PubMed.
  LOAD THIS SKILL WHEN: "搜尋文獻", "find papers", "PubMed", "學術搜尋"
  CAPABILITIES: MeSH expansion, citation metrics, batch retrieval
---

# 文獻搜尋 (Literature Search)

## 可用 Tools

| Tool | 用途 |
| ---- | ---- |
| `search_literature` | 基本搜尋 |
| `generate_search_queries` | MeSH 詞彙擴展 |
| `get_citation_metrics` | 引用指標 |
| `fetch_article_details` | 文章詳情 |

## 輸入/輸出

**輸入**：
- query (string): 搜尋關鍵字
- limit (int): 結果數量限制
- min_year (int, optional): 最早年份

**輸出**：
- pmids (string[]): PMID 列表
- articles (Article[]): 文章摘要
- search_strategy (string): 搜尋策略說明

## 使用方式

請參考 AGENTS.md 的「當前任務」區塊獲取具體參數和完成條件。
```

### 檔案所有權對照表 (精簡版)

> **注意**：完整版請見下方「📊 檔案所有權對照表 (Capability-Centric 版)」。

| 檔案 | 誰維護 | 內容 |
| ---- | ------ | ---- |
| `.claude/skills/*/SKILL.md` | 用戶 | 技能說明 (穩定，不刪除) |
| `.ccm/capabilities/*.yaml` | 用戶/UI | 能力定義與 Skill 關聯 |
| `AGENTS.md` | 編譯器 | 當前任務指令 (動態注入) |

### 原則 8：觸發前編譯 (Pre-Trigger Compilation)

```
┌─────────────────────────────────────────────────────────────────────┐
│                     時序：編譯必須在 Agent 觸發前完成                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ❌ 錯誤的時序：                                                     │
│  ──────────────                                                      │
│  用戶輸入 /cp.write_report                                          │
│       ↓                                                              │
│  Agent 觸發，載入 SKILL.md (已經太晚了！)                           │
│       ↓                                                              │
│  想要修改 → 但已經載入了                                            │
│                                                                      │
│  ✅ 正確的時序：                                                     │
│  ──────────────                                                      │
│  用戶輸入 /cp.write_report                                          │
│       ↓                                                              │
│  VS Code Extension 攔截 (Agent 尚未觸發！)                          │
│       ↓                                                              │
│  呼叫 Python/TS 編譯器                                              │
│       ↓                                                              │
│  編譯器：                                                            │
│    1. 讀取 graph.yaml → 解析當前狀態                                │
│    2. 讀取相關 SKILL.md → 選擇需要的                                │
│    3. 生成 .ccm/compiled/current.md                                 │
│    4. 更新 AGENTS.md 的「當前執行」區塊                             │
│       ↓                                                              │
│  編譯完成，觸發 Agent                                                │
│       ↓                                                              │
│  Agent 讀取已編譯的 Prompt (正確的內容！)                           │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

**實現方式**：

```typescript
// extension/src/commands/executeCapability.ts

async function executeCapability(capabilityId: string, args: any) {
  // Step 1: 攔截，不直接觸發 Agent
  
  // Step 2: 呼叫編譯器 (Python subprocess 或 TypeScript)
  const compiler = new PromptCompiler();
  const compiledPrompt = await compiler.compile({
    capabilityId,
    currentState: await loadState(capabilityId),
    userArgs: args
  });
  
  // Step 3: 寫入生成空間
  await fs.writeFile('.ccm/compiled/current.md', compiledPrompt);
  
  // Step 4: 更新 AGENTS.md
  await updateAgentsMd(compiledPrompt);
  
  // Step 5: 現在才觸發 Agent
  await vscode.commands.executeCommand(
    'github.copilot.chat.open',
    { prompt: `請執行當前能力，參考 AGENTS.md` }
  );
}
```

### 原則 9：能力中心化管理 (Capability-Centric Management)

根據最終決策，我們**不再物理移動或刪除** `.claude/skills/` 目錄下的任何檔案，以確保系統穩定性並避免檔案衝突。

#### 核心策略：穩定技能庫 + 動態能力注入

```text
┌─────────────────────────────────────────────────────────────────────┐
│                  能力中心化架構 (Capability-Centric)                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  1. Stable Skills (穩定技能庫)                                       │
│     路徑：.claude/skills/                                            │
│     狀態：檔案不移動、不刪除。                                       │
│     操作：支援 Read (讀取)、Monitor (監視)、Add (新增)、Update (更新) │
│                                                                      │
│  2. Capability CRUD (能力動態管理)                                   │
│     核心：針對「能力 (Prompt)」進行動態調整。                        │
│     機制：透過 cp.py 與 AGENTS.md，在不改動 Skill 檔案的情況下，     │
│           動態編排與注入任務指令。                                   │
│                                                                      │
│  3. JIT 注入流程 (Just-in-Time Injection)                            │
│     當觸發 /cp.xxx 時，編譯器 (cp.py) 會：                           │
│     a. 讀取能力定義，識別當前步驟所需的 Skills                       │
│     b. 從 .claude/skills/ 中讀取對應的 SKILL.md 內容                 │
│     c. 將內容「注入」到 AGENTS.md 或臨時 Prompt 檔案中               │
│     d. Agent 透過閱讀 AGENTS.md 獲得精確的執行指令                   │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ 管理系統 (Management System)

系統提供兩層核心管理功能，重點在於「能力的編排」與「技能的維護」。

### 1. 能力管理 (Capability CRUD) - 「任務編排層」

管理高階指令（如 `/cp.write_report`）與其對應的技能組合。**這是系統最頻繁變動的部分**。

- **Create (建立)**:
  - **範例**：新增一個「撰寫 PDF 報告」的能力 (`/cp.write_pdf_report`)。
  - **操作**：定義指令名稱、撰寫 Prompt 模板，並從現有技能庫中**勾選/關聯**所需的 Skills。
- **Read (讀取)**:
  - 在 VS Code 側邊欄列出所有可用能力。
  - 查看某個能力關聯了哪些 Skills 及其執行邏輯。
- **Update (更新)**:
  - **範例**：原本的報告能力不支援文獻搜尋，現在要將 `literature-search` 加入該能力。
  - **操作**：修改能力定義，動態調整關聯的 Skills 或工作流步驟。
- **Delete (刪除)**:
  - 移除能力定義。
  - 自動清理相關的 `.prompt.md` 檔案。

**存儲位置**: `.ccm/capabilities/{id}.yaml`

### 2. 技能管理 (Skill CRUD) - 「原子技能層」

管理 `.claude/skills/` 中的原始技能檔案。

- **Create (建立)**: 向技能庫新增一個 Skill 目錄與 `SKILL.md`。
- **Read (讀取)**:
  - 監視並列出所有現存技能。
  - 顯示哪些 Skill 目前被哪些能力引用。
- **Update (更新)**: 編輯現有的 `SKILL.md` 內容。
- **Delete (禁止刪除)**: **系統不提供刪除現有 Skill 檔案的功能**，以避免破壞其他能力的依賴。
- **監視 (Monitor)**: 自動偵測用戶手動對 `SKILL.md` 的修改並同步到管理介面。

**存儲位置**: `.claude/skills/{id}/SKILL.md`

---

## 📊 檔案所有權對照表 (Capability-Centric 版)

| 檔案 | 誰維護 | 何時更新 | 內容 |
| ---- | ------ | -------- | ---- |
| `.claude/skills/*/SKILL.md` | 用戶/UI | 手動/新增/更新 | **技能庫**：穩定存儲，不移動不刪除 |
| `.ccm/capabilities/*.yaml` | 用戶 | 手動/UI | **能力定義**：Skill 的關聯與編排邏輯 |
| `AGENTS.md` | 編譯器 | 每次執行前 | **注入點**：包含當前步驟所需的 Skill 說明 |
| `.github/prompts/cp.*.prompt.md` | 編譯器 | 觸發能力時 | 自動生成的指令入口 |
| `.ccm/state/*.json` | 引擎 | 執行中 | 狀態追蹤與 Checkpoints |

---

## 🚀 執行流程與 API

---

## ⚠️ 關鍵澄清：什麼會動，什麼不動

> **這是最重要的設計決策，請務必理解！**

### 檔案不動的區域 (穩定區)

| 路徑 | 內容 | 操作限制 |
| ---- | ---- | -------- |
| `.claude/skills/*/SKILL.md` | Skill 說明文件 | Read / Add / Update（**不可 Delete**） |
| `.claude/skills/*/contract.yaml` | Skill 契約 (可選) | Read / Add / Update（**不可 Delete**） |

**原因**：Copilot 在對話啟動時從固定路徑 `.claude/skills/*/SKILL.md` 載入 Skills。中途移動或刪除會導致 Copilot 找不到檔案。

### 檔案會動的區域 (動態區)

| 路徑 | 內容 | 操作 |
| ---- | ---- | ---- |
| `.ccm/capabilities/*.yaml` | 能力定義 | 完整 CRUD |
| `.ccm/state/*.json` | 執行狀態 | 完整 CRUD |
| `AGENTS.md` | 當前任務指令 | **編譯器自動覆寫** |
| `.github/prompts/*.prompt.md` | 觸發器 | 用戶可新增修改 |

### 三個核心概念

| 概念 | 是什麼 | 由誰管理 | 存放位置 |
| ---- | ------ | -------- | -------- |
| **Tool** | 單一 API 調用 (如 MCP) | MCP Server | - |
| **Skill** | 多 Tool 編排的小任務 | 用戶（穩定） | `.claude/skills/` |
| **Capability** | 多 Skill 狀態機流程 | 用戶/UI（動態） | `.ccm/capabilities/` |

---

## 🏗️ 架構概覽

### 系統分層

```text
┌─────────────────────────────────────────────────────────────────────┐
│                     Interface Layer (VS Code Extension)              │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐                │
│  │ Skill        │ │ Capability   │ │ Execution    │                │
│  │ Browser      │ │ Builder      │ │ Monitor      │                │
│  └──────────────┘ └──────────────┘ └──────────────┘                │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     Engine Layer (Python/TypeScript)                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐                │
│  │ Skill        │ │ Capability   │ │ Prompt       │                │
│  │ Registry     │ │ Resolver     │ │ Compiler     │                │
│  └──────────────┘ └──────────────┘ └──────────────┘                │
│  ┌──────────────┐ ┌──────────────┐                                  │
│  │ State        │ │ Transition   │                                  │
│  │ Manager      │ │ Engine       │                                  │
│  └──────────────┘ └──────────────┘                                  │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     Knowledge Layer                                  │
│  ┌────────────────────────┐ ┌────────────────────────┐             │
│  │ .claude/skills/ (200+) │ │ .ccm/capabilities/     │             │
│  │ [穩定: 不移動/不刪除]   │ │ [動態: 完整 CRUD]      │             │
│  └────────────────────────┘ └────────────────────────┘             │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     Output Layer (Generated Prompts)                 │
│  ┌──────────────────────────────────────────────────────────┐      │
│  │ AGENTS.md  │  .prompt.md files  │  Checkpoint JSON       │      │
│  └──────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📦 核心資料結構

### 1. Skill 元數據格式 (skill.contract.yaml)

每個 Skill 目錄下除了 `SKILL.md` 外，新增結構化的契約檔案：

```yaml
# .claude/skills/literature-search/contract.yaml

id: literature-search
version: "1.0"

# ─────────────────────────────────────────────────────
# 語義標籤 (用於檢索匹配)
# ─────────────────────────────────────────────────────
semantic_tags:
  domain: ["medical", "academic", "research"]
  action: ["search", "retrieve", "query"]
  object: ["literature", "paper", "article", "publication"]

# ─────────────────────────────────────────────────────
# 觸發條件 (何時應該使用這個 Skill)
# ─────────────────────────────────────────────────────
triggers:
  keywords:
    zh: ["搜尋文獻", "找論文", "PubMed", "學術搜尋"]
    en: ["search papers", "find articles", "literature search"]
  patterns:
    - ".*搜尋.*文獻.*"
    - ".*find.*paper.*"
  context_conditions:
    - "user.intent == 'research'"
    - "task.requires_evidence == true"

# ─────────────────────────────────────────────────────
# 輸入/輸出契約 (用於流程串接驗證)
# ─────────────────────────────────────────────────────
contract:
  inputs:
    - name: query
      type: string
      required: true
      description: "搜尋關鍵字或 PICO 問題"
    - name: limit
      type: integer
      required: false
      default: 20
    - name: filters
      type: object
      required: false
      schema:
        min_year: integer
        article_types: string[]
        
  outputs:
    - name: pmids
      type: string[]
      description: "找到的 PMID 列表"
    - name: articles
      type: Article[]
      description: "文章摘要資訊"
    - name: search_strategy
      type: string
      description: "使用的搜尋策略說明"

# ─────────────────────────────────────────────────────
# 完成條件 (何時算「做完」)
# ─────────────────────────────────────────────────────
completion_conditions:
  success:
    - "outputs.pmids.length > 0"
    - "outputs.search_strategy != null"
  acceptable:
    - "outputs.pmids.length >= 5"
  optimal:
    - "outputs.pmids.length >= 10"
    - "outputs.articles.some(a => a.rcr > 2.0)"

# ─────────────────────────────────────────────────────
# 依賴的 Tools
# ─────────────────────────────────────────────────────
tools:
  required:
    - mcp_pubmed_search_search_literature
    - mcp_pubmed_search_fetch_article_details
  optional:
    - mcp_pubmed_search_generate_search_queries
    - mcp_pubmed_search_get_citation_metrics
```

### 2. Capability 圖定義 (capability.graph.yaml)

```yaml
# .claude/capabilities/write-report/graph.yaml

id: write-report
version: "1.0"
name: "文獻報告撰寫"

# ─────────────────────────────────────────────────────
# 複合狀態定義
# ─────────────────────────────────────────────────────
states:
  capability_level:
    - id: initializing
      description: "識別輸入類型"
    - id: gathering
      description: "收集文獻內容"
    - id: analyzing
      description: "分析與整理"
    - id: writing
      description: "撰寫報告"
    - id: completed
      description: "完成"
      
  # Skill 級狀態由各 Skill 自己管理

# ─────────────────────────────────────────────────────
# 節點定義 (使用抽象需求，非具體 Skill)
# ─────────────────────────────────────────────────────
nodes:
  - id: start
    type: control.start
    next_state: initializing

  - id: identify_input
    type: abstract                    # 抽象節點！
    requirement:
      capabilities: ["input_classification"]
      inputs: ["user_input"]
      outputs: ["input_type", "source"]
    # Runtime 會從 200 個 Skill 中找到匹配的

  - id: branch_input
    type: control.branch
    conditions:
      - expression: "input_type == 'pdf'"
        target: read_content
      - expression: "input_type == 'pmid'"
        target: fetch_article
      - expression: "input_type == 'search_query'"
        target: search_loop_start

  - id: read_content
    type: abstract
    requirement:
      capabilities: ["content_extraction"]
      accepts: ["pdf", "html", "text"]
      outputs: ["content", "metadata"]

  - id: fetch_article
    type: skill
    skill_id: pubmed-fetcher         # 明確指定
    enter_state: gathering

  - id: search_loop_start
    type: control.loop_start
    max_iterations: 5
    enter_state: gathering

  - id: search_literature
    type: skill
    skill_id: literature-search

  - id: evaluate_results
    type: control.branch
    conditions:
      - name: enough
        expression: "results.count >= 10 OR iteration >= 3"
        target: search_loop_end
      - name: not_enough
        expression: "results.count < 10 AND iteration < 3"
        target: expand_search

  - id: expand_search
    type: skill
    skill_id: query-expander

  - id: search_loop_end
    type: control.loop_end
    loop_start: search_loop_start

  - id: user_confirm
    type: interaction.select
    prompt: "請選擇要分析的文獻 (可多選)"
    options_from: "results.articles"
    display_fields: ["title", "year", "rcr"]

  - id: merge_content
    type: control.merge
    enter_state: analyzing

  - id: write_report
    type: skill
    skill_id: report-writer
    enter_state: writing

  - id: end
    type: control.end
    enter_state: completed

# ─────────────────────────────────────────────────────
# 邊定義 (明確的跳轉條件)
# ─────────────────────────────────────────────────────
edges:
  - from: start
    to: identify_input
    type: sequence

  - from: identify_input
    to: branch_input
    type: sequence

  - from: read_content
    to: merge_content
    type: sequence

  - from: fetch_article
    to: merge_content
    type: sequence

  - from: search_loop_start
    to: search_literature
    type: sequence

  - from: search_literature
    to: evaluate_results
    type: sequence

  - from: expand_search
    to: search_loop_start
    type: iteration

  - from: search_loop_end
    to: user_confirm
    type: sequence

  - from: user_confirm
    to: merge_content
    type: sequence

  - from: merge_content
    to: write_report
    type: sequence

  - from: write_report
    to: end
    type: sequence

# ─────────────────────────────────────────────────────
# Fallback 策略
# ─────────────────────────────────────────────────────
fallback:
  on_skill_failure:
    strategy: retry_then_alternative
    max_retries: 2
    alternatives:
      literature-search: [manual-search-instruction]
      pdf-reader: [ask-user-paste-content]
      
  on_loop_exhausted:
    strategy: ask_user
    message: "搜尋了 {iteration} 次仍未找到足夠文獻，是否要調整搜尋條件？"
```

### 3. 執行狀態格式 (execution.state.json)

```json
{
  "execution_id": "exec-20260105-123456",
  "capability_id": "write-report",
  "started_at": "2026-01-05T10:30:00Z",
  
  "capability_state": {
    "current": "gathering",
    "history": ["initializing", "gathering"]
  },
  
  "graph_state": {
    "current_node": "search_literature",
    "path": ["start", "identify_input", "branch_input", "search_loop_start", "search_literature"],
    "loop_iterations": {
      "search_loop_start": 2
    }
  },
  
  "skill_states": {
    "literature-search": {
      "status": "running",
      "attempt": 1,
      "inputs": {"query": "AI anesthesia"},
      "partial_outputs": {"pmids": ["12345", "67890"]}
    }
  },
  
  "variables": {
    "input_type": "search_query",
    "results": {
      "count": 8,
      "articles": [...]
    }
  },
  
  "checkpoints": [
    {
      "node": "search_loop_start",
      "iteration": 1,
      "timestamp": "2026-01-05T10:31:00Z",
      "snapshot": {...}
    }
  ]
}
```

---

## � 編譯流程詳解 (Pre-Trigger Compilation)

這是整個系統的核心：**在 Agent 觸發前完成編譯**。

### 編譯觸發時機

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        編譯觸發點                                    │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  觸發點 1: 用戶執行 /cp.xxx 命令                                     │
│  ────────────────────────────────                                   │
│  用戶: /cp.write_report "AI in anesthesia"                          │
│       ↓                                                              │
│  Extension 攔截 → 編譯 → 觸發 Agent                                  │
│                                                                      │
│  觸發點 2: Agent 完成一個節點，需要下一步指令                        │
│  ────────────────────────────────────────────                        │
│  Agent: "搜尋完成，找到 15 篇文獻"                                   │
│       ↓                                                              │
│  Extension 偵測到狀態變化 → 編譯下一步 → 更新 AGENTS.md              │
│                                                                      │
│  觸發點 3: 用戶從 checkpoint 恢復                                    │
│  ────────────────────────────────                                   │
│  用戶: /cp.resume exec-20260105-123456                              │
│       ↓                                                              │
│  Extension 載入狀態 → 編譯當前步驟 → 觸發 Agent                      │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 編譯器架構

```python
# src/capability_engine/compiler/prompt_compiler.py

class PromptCompiler:
    """
    核心編譯器：將 Capability Graph + State 編譯成 Prompt
    
    輸入：
    - capability_id: 要執行的能力
    - current_state: 當前執行狀態 (從 .ccm/state/ 載入)
    - user_args: 用戶傳入的參數
    
    輸出：
    - compiled_prompt: 完整的 Markdown Prompt
    - skills_to_inject: 需要注入的 Skill 列表
    """
    
    def __init__(self, workspace_root: Path):
        self.workspace = workspace_root
        self.skill_registry = SkillRegistry(workspace_root / ".claude/skills")
        self.template_engine = Jinja2Engine(workspace_root / "src/capability_engine/compiler/templates")
    
    def compile(
        self, 
        capability_id: str, 
        current_state: ExecutionState | None = None,
        user_args: dict | None = None
    ) -> CompiledPrompt:
        """主編譯流程"""
        
        # Step 1: 載入 Capability Graph (只讀)
        graph = self._load_graph(capability_id)
        
        # Step 2: 確定當前節點
        current_node = self._resolve_current_node(graph, current_state)
        
        # Step 3: 選擇需要的 Skills (從 200 個中選出 3-5 個)
        required_skills = self._select_skills(graph, current_node)
        
        # Step 4: 讀取 SKILL.md 內容 (只讀)
        skill_contents = self._load_skill_contents(required_skills)
        
        # Step 5: 渲染模板
        compiled = self._render_prompt(
            graph=graph,
            current_node=current_node,
            skills=skill_contents,
            state=current_state,
            args=user_args
        )
        
        # Step 6: 寫入生成空間 (.ccm/compiled/)
        self._write_compiled(compiled)
        
        return compiled
    
    def _load_graph(self, capability_id: str) -> CapabilityGraph:
        """從 .claude/capabilities/{id}/graph.yaml 載入 (只讀)"""
        path = self.workspace / f".claude/capabilities/{capability_id}/graph.yaml"
        return CapabilityGraph.from_yaml(path)
    
    def _select_skills(self, graph: CapabilityGraph, node: GraphNode) -> list[str]:
        """
        智慧選擇 Skills：
        - 當前節點需要的 Skill
        - 下一個可能節點需要的 Skill (預載)
        - Fallback 需要的 Skill
        """
        skills = set()
        
        # 當前節點
        if node.skill_id:
            skills.add(node.skill_id)
        
        # 抽象節點解析
        if node.type == NodeType.ABSTRACT:
            resolved = self.skill_registry.resolve_abstract(node.requirement)
            skills.update(resolved)
        
        # 下一步預載 (最多 2 個)
        next_nodes = graph.get_next_nodes(node.id)
        for next_node in next_nodes[:2]:
            if next_node.skill_id:
                skills.add(next_node.skill_id)
        
        return list(skills)
    
    def _write_compiled(self, compiled: CompiledPrompt):
        """寫入 .ccm/compiled/ (可寫)"""
        output_dir = self.workspace / ".ccm/compiled"
        output_dir.mkdir(parents=True, exist_ok=True)
        
        # 當前 Prompt
        (output_dir / "current.md").write_text(compiled.prompt)
        
        # 元數據
        (output_dir / "current.meta.json").write_text(
            json.dumps(compiled.metadata, indent=2)
        )
```

### 編譯輸出格式

編譯器生成 `.ccm/compiled/current.md`：

```markdown
<!-- .ccm/compiled/current.md - 自動生成，請勿手動編輯 -->
<!-- Generated: 2026-01-05T10:30:00Z -->
<!-- Capability: write-report -->
<!-- Node: search_literature -->

# 🎯 當前任務：文獻報告撰寫

## 📍 執行狀態

| 項目 | 值 |
| ---- | -- |
| 能力 | write-report |
| 階段 | gathering (收集文獻內容) |
| 當前節點 | search_literature |
| 迴圈 | 第 2 次 / 最多 5 次 |

## 📋 你現在要做的事

執行 **literature-search** 技能：

### 步驟

1. 使用 `mcp_pubmed_search_search_literature` 搜尋
   - query: "AI anesthesia"  
   - limit: 20
   - min_year: 2020

2. 使用 `mcp_pubmed_search_get_citation_metrics` 取得引用指標
   - sort_by: "relative_citation_ratio"

3. 回報結果：
   - 找到多少篇文獻？
   - 列出 PMID 清單
   - 說明使用的搜尋策略

### ✅ 完成條件

滿足以下條件才算完成：

- [ ] 找到 >= 10 篇文獻
- [ ] 包含近 3 年 (2023-2026) 的文獻
- [ ] 至少有 2 篇 RCR > 2.0 的高引用文章

### ⚠️ 如果結果不足

- 結果 < 10 篇：使用 `mcp_pubmed_search_generate_search_queries` 擴展搜尋
- 仍然不足：詢問用戶是否調整搜尋條件

---

## 📚 可用技能

<details>
<summary><strong>literature-search</strong> - 文獻搜尋</summary>

[以下內容從 .claude/skills/literature-search/SKILL.md 注入]

### 描述
使用多種 MCP Tools 搜尋學術文獻...

### 可用 Tools
| Tool | 用途 |
| ---- | ---- |
| `search_literature` | 基本搜尋 |
| `generate_search_queries` | MeSH 詞彙擴展 |
...

</details>

<details>
<summary><strong>query-expander</strong> - 查詢擴展 (備用)</summary>

[從 .claude/skills/query-expander/SKILL.md 注入]

</details>

---

## ➡️ 下一步預告

完成後將進入 `user_confirm` 節點，請用戶選擇要分析的文獻。
```

### AGENTS.md 更新機制

編譯器同時更新 `AGENTS.md` 的動態區塊：

```python
# src/capability_engine/compiler/agents_md_updater.py

class AgentsMdUpdater:
    """
    更新 AGENTS.md 的「當前執行能力」區塊
    
    策略：使用標記區塊，只更新標記內的內容
    """
    
    START_MARKER = "<!-- CCM:CURRENT_EXECUTION:START -->"
    END_MARKER = "<!-- CCM:CURRENT_EXECUTION:END -->"
    
    def update(self, compiled_prompt_path: Path):
        agents_md = self.workspace / "AGENTS.md"
        content = agents_md.read_text()
        
        # 讀取編譯後的 Prompt
        compiled = (self.workspace / compiled_prompt_path).read_text()
        
        # 替換標記區塊
        new_content = self._replace_between_markers(
            content, 
            self.START_MARKER, 
            self.END_MARKER,
            f"\n{compiled}\n"
        )
        
        agents_md.write_text(new_content)
```

---

## �🔄 核心流程

### 流程 1：Capability 觸發與解析

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                      │
│  用戶輸入: "幫我搜尋 AI 在麻醉的應用，然後寫一份報告"               │
│                                                                      │
│      │                                                               │
│      ▼                                                               │
│  ┌──────────────────┐                                               │
│  │  Intent Parser   │  ← 從 registry.yaml 匹配                      │
│  │  (關鍵字匹配)     │                                               │
│  └──────────────────┘                                               │
│      │                                                               │
│      │ 匹配到: write-report (score: 0.95)                           │
│      ▼                                                               │
│  ┌──────────────────┐                                               │
│  │  Load Capability │  ← 載入 graph.yaml                            │
│  │  Graph           │                                               │
│  └──────────────────┘                                               │
│      │                                                               │
│      ▼                                                               │
│  ┌──────────────────┐                                               │
│  │  Resolve Skills  │  ← 解析抽象節點，找到具體 Skill               │
│  │  (只載入需要的)   │     從 200 個中選出 5 個相關的                │
│  └──────────────────┘                                               │
│      │                                                               │
│      ▼                                                               │
│  ┌──────────────────┐                                               │
│  │  Compile Prompt  │  ← 生成當前步驟的指令                         │
│  └──────────────────┘                                               │
│      │                                                               │
│      ▼                                                               │
│  輸出: 更新 AGENTS.md 的「當前執行能力」區塊                        │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 流程 2：狀態轉移與 Prompt 更新

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                      │
│  Agent 完成一個 Skill，回報結果                                      │
│                                                                      │
│      │                                                               │
│      ▼                                                               │
│  ┌──────────────────┐                                               │
│  │  Parse Output    │  ← 從 Agent 回應中提取結構化輸出              │
│  └──────────────────┘                                               │
│      │                                                               │
│      ▼                                                               │
│  ┌──────────────────┐                                               │
│  │  Evaluate        │  ← 檢查完成條件                               │
│  │  Completion      │     results.count >= 10?                      │
│  └──────────────────┘                                               │
│      │                                                               │
│      ├─── 不滿足 ───► 執行 Fallback 或迴圈                          │
│      │                                                               │
│      └─── 滿足 ───► 進入下一節點                                    │
│              │                                                       │
│              ▼                                                       │
│  ┌──────────────────┐                                               │
│  │  Update State    │  ← 更新 capability_state + graph_state        │
│  └──────────────────┘                                               │
│              │                                                       │
│              ▼                                                       │
│  ┌──────────────────┐                                               │
│  │  Save Checkpoint │  ← 持久化到 checkpoints/                      │
│  └──────────────────┘                                               │
│              │                                                       │
│              ▼                                                       │
│  ┌──────────────────┐                                               │
│  │  Compile Next    │  ← 生成下一步的 Prompt                        │
│  │  Prompt          │                                               │
│  └──────────────────┘                                               │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 流程 3：Prompt 編譯輸出格式

```markdown
<!-- AGENTS.md 動態生成的區塊 -->

## 🎯 當前執行的能力

**能力**: write-report (文獻報告撰寫)  
**狀態**: gathering (收集文獻內容)  
**當前節點**: search_literature (迴圈第 2 次)

### 📍 你現在要做的事

執行 `literature-search` Skill：

1. 使用 `search_literature` 搜尋：
   - Query: "AI anesthesia"
   - Limit: 20
   - Min year: 2020

2. 如果結果 < 10 篇，使用 `generate_search_queries` 擴展

3. 完成後回報：
   - 找到多少篇？
   - PMID 清單
   - 搜尋策略說明

### ✅ 完成條件

- [ ] results.count >= 10
- [ ] 包含近 3 年文獻
- [ ] 有高引用文章 (RCR > 2.0)

### ➡️ 下一步

滿足條件後，將進入 `user_confirm` 節點，請用戶選擇要分析的文獻。

---

### 📚 當前可用的 Skills

<details>
<summary>literature-search</summary>

[SKILL.md 內容動態注入]

</details>

<details>
<summary>query-expander (備用)</summary>

[SKILL.md 內容動態注入]

</details>
```

---

## 🖥️ UI/UX 設計

### MVP 介面：VS Code Tree View + Quick Pick

```
┌─────────────────────────────────────────────────────────────────────┐
│ EXPLORER                                                             │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│ ▼ CAPABILITY MANAGER                                                 │
│   │                                                                  │
│   ├─ 📊 Execution Status                                            │
│   │    └─ ▶ write-report [gathering] ← 點擊展開詳情                 │
│   │         ├─ ✅ identify_input                                    │
│   │         ├─ ✅ branch_input                                      │
│   │         ├─ 🔄 search_loop (2/5)                                 │
│   │         │    └─ 🔵 search_literature ← 當前執行                 │
│   │         ├─ ⏳ user_confirm                                      │
│   │         ├─ ⏳ write_report                                      │
│   │         └─ ⏳ end                                               │
│   │                                                                  │
│   ├─ 📁 Capabilities (20)                                           │
│   │    ├─ write-report                                              │
│   │    ├─ project-deploy                                            │
│   │    └─ ...                                                       │
│   │                                                                  │
│   └─ 🔧 Skills (29 loaded / 200 total)                              │
│        ├─ literature-search ✓                                       │
│        ├─ pdf-reader ✓                                              │
│        ├─ query-expander ✓                                          │
│        └─ [Load more...]                                            │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│ 右鍵選單 (on Capability)                                             │
├─────────────────────────────────────────────────────────────────────┤
│ ▶ Start Capability                                                   │
│ ⏸ Pause Execution                                                   │
│ ⏹ Stop Execution                                                    │
│ 📋 View Graph (Open Webview)                                        │
│ ✏️ Edit Graph                                                       │
│ 📊 View Execution History                                           │
└─────────────────────────────────────────────────────────────────────┘
```

### 互動節點的 UI 處理

當執行到 `interaction.select` 節點時：

```
┌─────────────────────────────────────────────────────────────────────┐
│ 🔔 Capability Manager: User Input Required                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│ 請選擇要分析的文獻 (可多選)：                                        │
│                                                                      │
│ ☑ [2024] AI in anesthesia: A systematic review (RCR: 3.2)          │
│ ☑ [2023] Machine learning for depth of anesthesia (RCR: 2.8)       │
│ ☐ [2022] Deep learning in perioperative care (RCR: 2.1)            │
│ ☐ [2024] Automated anesthesia delivery systems (RCR: 1.9)          │
│ ☐ [2023] Neural networks for vital sign prediction (RCR: 1.5)      │
│                                                                      │
│ [全選] [反選] [按 RCR 排序] [按年份排序]                             │
│                                                                      │
│                                    [Cancel]  [Confirm Selection]     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🧩 核心機制詳解

### 1. 抽象節點 (Abstract Node) 匹配演算法

在 MVP 階段，`AbstractNodeResolver` 採用以下優先級進行匹配：

1.  **能力標籤 (Capability Tags)**：精確匹配 `contract.yaml` 中的 `capabilities` 列表。
2.  **語義標籤 (Semantic Tags)**：計算 `requirement` 描述與 Skill `semantic_tags` 的交集。
3.  **輸入/輸出契約 (I/O Contract)**：驗證候選 Skill 的 `inputs` 和 `outputs` 是否能與上下文串接。

**匹配流程**：
- 掃描 `.claude/skills/*/contract.yaml`。
- 過濾出符合 `capabilities` 標籤的 Skills。
- 若有多個候選者，優先選擇 `optimal` 完成條件與當前目標最接近的。
- 若無候選者，觸發 `fallback` 策略（如：詢問用戶或使用通用搜尋 Skill）。

### 2. 互動節點 (Interaction Node) 握手協議

當 Engine 執行到 `interaction.*` 類型節點時：

1.  **Engine 側**：
    - 更新 `execution.state.json` 中的 `status` 為 `WAITING_FOR_USER`。
    - 將 `interaction_context`（如選項列表、提示詞）寫入狀態文件。
    - 停止當前編譯循環，等待外部信號。
2.  **Extension 側**：
    - 監聽到狀態變更（File Watcher）。
    - 彈出 VS Code 原生 UI（QuickPick, InputBox 或 Webview）。
    - 用戶操作完成後，將結果寫回 `execution.state.json` 的 `user_input` 欄位。
    - 呼叫 `ccm.resume` 命令，觸發 Engine 進行下一輪編譯。

### 3. Prompt 編譯模板範例 (AGENTS.md)

編譯器會將當前狀態轉化為 Agent 可理解的指令。

**編譯後的 AGENTS.md 結構**：

```markdown
# 🤖 當前任務指令 (由 CCM 自動生成)

## 📍 當前進度
- **能力**: 文獻報告撰寫 (write-report)
- **階段**: 收集文獻內容 (gathering)
- **當前步驟**: 執行 `literature-search` (Node: search_literature)

## 📝 任務背景
用戶想要針對「AI 在麻醉領域的應用」撰寫一份報告。

## 🛠️ 當前可用 Skills (已注入)
> 以下是為完成當前步驟特別挑選的技能說明：

### [Skill: literature-search]
(此處注入 .claude/skills/literature-search/SKILL.md 的內容)

## 📥 輸入數據
- `query`: "Artificial Intelligence in Anesthesiology"
- `limit`: 10

## ⚙️ 執行指令
1. 請使用 `mcp_pubmed_search_search_literature` 進行搜尋。
2. 搜尋完成後，請將結果存入 `results.pmids`。
3. **重要**：完成後請回報「步驟已完成」，不要自行開始下一個階段。

## 💾 狀態追蹤
(此處包含加密或結構化的 Checkpoint 資訊，用於 Agent 失敗時恢復)
```

---

## 🛡️ 錯誤處理與恢復路徑

### 1. Skill 執行失敗
- **偵測**：Agent 回報錯誤或輸出不符合 `contract.yaml` 的 `success` 條件。
- **路徑**：Engine 標記該節點為 `FAILED`，根據 `fallback` 策略嘗試 `retry` 或切換 `alternative` Skill。

### 2. 狀態不一致
- **偵測**：`execution.state.json` 損壞或與實際文件狀態不符。
- **路徑**：提供「重置到上一個 Checkpoint」功能，清空當前 `AGENTS.md` 並重新編譯。

### 3. Agent 迷失 (Hallucination)
- **偵測**：Agent 執行了不在當前 Skill 授權範圍內的 Tools。
- **路徑**：在 `AGENTS.md` 中加強 `Constraints` 區塊，並在 Extension 側監控 Tool 呼叫日誌。

---

## � 安全與隱私 (Security & Privacy)

1.  **本地執行 (Local First)**：所有編譯、檢索與狀態管理均在本地完成，不依賴雲端服務（除了 Copilot 本身）。
2.  **憑證隔離**：`contract.yaml` 與 `SKILL.md` 中嚴禁包含 API Keys 或憑證。所有敏感資訊應透過環境變數或 VS Code Secret Storage 管理。
3.  **Prompt 注入審查**：編譯器在注入 `SKILL.md` 內容前會進行簡單的過濾，防止惡意指令注入（Prompt Injection）。
4.  **數據最小化**：僅將當前步驟所需的 Skill 說明注入 `AGENTS.md`，減少數據暴露風險並節省 Context Window。

---

## �📅 MVP 實作優先級 (更新)

### Phase 1：核心骨架 (Week 1-2)

| 優先級 | 任務 | 輸出 |
|--------|------|------|
| P0 | Skill Contract 格式定義 | `contract.yaml` schema |
| P0 | Skill Registry 實作 | `SkillRegistry` class |
| P0 | 基礎 Prompt Compiler | 能把 graph → AGENTS.md |
| P1 | State Manager | 讀寫 execution.state.json |

### Phase 2：流程控制 (Week 3-4)

| 優先級 | 任務 | 輸出 |
|--------|------|------|
| P0 | 分支節點處理 | `control.branch` 邏輯 |
| P0 | 迴圈節點處理 | `control.loop_*` 邏輯 |
| P1 | 抽象節點解析 | `AbstractNodeResolver` |
| P1 | Checkpoint 機制 | 儲存/恢復執行狀態 |

### Phase 3：VS Code 整合 (Week 5-6)

| 優先級 | 任務 | 輸出 |
|--------|------|------|
| P0 | Skill Tree View | 顯示所有 Skills |
| P0 | Execution Tree View | 顯示當前進度 |
| P1 | Quick Pick 互動 | 處理 `interaction.*` 節點 |
| P2 | Webview 圖形化 | 視覺化執行流程 |

### Phase 4：完善與測試 (Week 7-8)

| 優先級 | 任務 | 輸出 |
|--------|------|------|
| P1 | Fallback 機制 | 錯誤處理流程 |
| P1 | 端到端測試 | write-report 完整流程 |
| P2 | 效能優化 | 200+ Skills 的檢索效率 |
| P2 | 文件完善 | 使用者指南 |

---

## ⚠️ MVP 邊界 (Out of Scope)

以下功能**不在** MVP 範圍：

1. **向量資料庫** - MVP 使用關鍵字匹配 + 標籤過濾
2. **可視化拖拉編輯器** - MVP 只有 Tree View + YAML 編輯
3. **多 Agent 協作** - MVP 只有單一 Copilot Agent
4. **遠端 Skill 倉庫** - MVP 只有本地 Skills
5. **自動知識萃取** - MVP 需要人工更新 SKILL.md

---

## 🔑 成功指標

### 功能性指標

- [ ] 能處理 50+ Skills 而不崩潰
- [ ] write-report Capability 能端到端執行
- [ ] 中斷後能從 checkpoint 恢復
- [ ] 迴圈最多執行 5 次後強制退出

### 效能指標

- [ ] Skill 檢索 < 100ms (50 個 Skills)
- [ ] Prompt 編譯 < 500ms
- [ ] UI 更新 < 200ms

### 使用者體驗指標

- [ ] 用戶不需要手動編輯 AGENTS.md
- [ ] 執行進度可視化
- [ ] 錯誤訊息清晰可懂

---

## 📁 建議的目錄結構

```text
copilot-capability-manager/
│
├── .claude/                       # Layer 1: 用戶源碼 (只讀)
│   ├── skills/                    # 200+ Skills
│   │   ├── literature-search/
│   │   │   ├── SKILL.md          # 人類可讀說明 (用戶維護)
│   │   │   └── contract.yaml     # 機器可讀契約 (用戶維護)
│   │   └── ...
│   │
│   ├── capabilities/              # 20-50 Capabilities
│   │   ├── registry.yaml         # 觸發條件索引
│   │   └── write-report/
│   │       ├── CAPABILITY.md     # 人類可讀說明
│   │       └── graph.yaml        # 圖定義
│   │
│   └── templates/                 # 模板
│       ├── skill.contract.template.yaml
│       └── capability.graph.template.yaml
│
├── .ccm/                          # Layer 2: 生成空間 (程式可寫)
│   ├── compiled/                  # 編譯後的 Prompt
│   │   ├── current.md            # 當前執行的完整 Prompt
│   │   └── history/              # 歷史編譯結果
│   │
│   ├── state/                     # 執行狀態
│   │   ├── active.json           # 當前執行狀態
│   │   └── checkpoints/          # 檢查點
│   │
│   ├── cache/                     # 快取
│   │   ├── skills.index.json     # Skills 索引快取
│   │   └── contracts/            # 解析後的契約快取
│   │
│   └── logs/                      # 執行日誌
│       └── traces/               # 執行軌跡
│
├── src/
│   └── capability_engine/
│       ├── registry/              # Skill & Capability 註冊
│       │   ├── skill_registry.py
│       │   └── capability_registry.py
│       │
│       ├── compiler/              # Prompt 編譯器 ⭐ 核心
│       │   ├── __init__.py
│       │   ├── prompt_compiler.py # 主編譯器
│       │   ├── skill_injector.py  # Skill 內容注入
│       │   ├── state_renderer.py  # 狀態渲染
│       │   └── templates/         # Jinja2 模板
│       │       ├── capability_header.md.j2
│       │       ├── current_step.md.j2
│       │       └── skill_section.md.j2
│       │
│       ├── runtime/               # 執行時邏輯
│       │   ├── state_manager.py
│       │   ├── transition_engine.py
│       │   └── abstract_resolver.py
│       │
│       └── infrastructure/
│           └── mcp/               # MCP Server (可選)
│
├── extension/
│   └── src/
│       ├── commands/              # VS Code 命令 ⭐ 觸發入口
│       │   ├── executeCapability.ts   # 執行能力 (編譯 → 觸發)
│       │   ├── pauseCapability.ts     # 暫停
│       │   └── resumeCapability.ts    # 恢復
│       │
│       ├── providers/
│       │   ├── SkillTreeProvider.ts
│       │   ├── CapabilityTreeProvider.ts
│       │   └── ExecutionTreeProvider.ts
│       │
│       └── services/
│           ├── CompilerBridge.ts      # 呼叫 Python 編譯器
│           ├── StateWatcher.ts        # 監聽狀態變化
│           └── AgentsMdUpdater.ts     # 更新 AGENTS.md
│
├── AGENTS.md                      # Layer 3: Agent 入口
├── .github/prompts/               # Prompt Files
│
└── docs/
    ├── MVP-SPEC.md               # 本文件
    └── ARCHITECTURE.md
```

### 檔案所有權對照表

| 檔案/目錄 | 所有權 | 誰可以修改 | 用途 |
| -------- | ------ | -------- | ---- |
| `.claude/skills/*/SKILL.md` | 用戶 | 用戶手動 | 技能定義源碼 |
| `.claude/skills/*/contract.yaml` | 用戶 | 用戶手動 | 技能契約源碼 |
| `.claude/capabilities/*/graph.yaml` | 用戶 | 用戶手動 | 能力圖源碼 |
| `.ccm/compiled/*` | 系統 | 編譯器自動 | 編譯後的 Prompt |
| `.ccm/state/*` | 系統 | 引擎自動 | 執行狀態 |
| `AGENTS.md` | 混合 | 編譯器自動更新區塊 | Agent 入口 |

---

## 🎯 立即下一步

1. **確認這份 Spec** - 有任何需要調整的嗎？
2. **建立 `contract.yaml` 模板** - 為現有 29 個 Skills 逐步添加
3. **實作 `SkillRegistry`** - 核心骨架第一步
4. **實作簡化版 `PromptCompiler`** - 能把當前節點編譯成指令

