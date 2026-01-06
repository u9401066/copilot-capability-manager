# Roadmap

> 🔬 **研究導向路線圖** - 這是一個探索性專案，版本迭代以概念驗證為主

## 🚀 執行路線圖 (Execution Roadmap)

### 階段 1：MVP - 核心引擎與 Skill Bank (當前階段)
**目標**：建立基礎架構，解決 200+ Skills 的載入與管理問題。

- [x] **Git 環境配置** (u9401066)
- [x] **市場調研 (Market Research)** - 執行 10+ 次搜尋，確認無重複輪子
- [x] **MVP 規格書 (MVP-SPEC.md)** - 定義設計原則與資料結構
  - [x] **設計原則**：不使用 KG (Knowledge Graph)，改用結構化 Tree + 條件分支
- [x] **Skill Bank 核心實作**
  - [x] `SkillBankService`: 備份、同步、Registry 管理
  - [x] `ProfileManager`: Profile 定義與切換邏輯
  - [x] `SkillSyncEngine`: 高階同步 API 與事件系統
- [x] **VS Code Extension UI**
  - [x] **Skill TreeView**: 顯示活躍與可用 Skills (Bank)
  - [x] **Skill Editor**: 可視化編輯 SKILL.md 與 MCP Tools 整合
  - [x] **Capability Builder**: 視覺化流程編輯器
  - [x] **Skill Sync Flow**: 實作 Bank <-> Active 啟用機制
- [ ] **Prompt Compiler (MVP)**
  - [ ] 解析 `graph.yaml` 並生成 `AGENTS.md`
  - [ ] 整合 Skill Bank 自動同步所需 Skills
- [ ] **整合測試**
  - [ ] 測試 `/cp.xxx` 觸發時的自動同步流程
  - [ ] 驗證 Copilot 是否正確讀取同步後的 `SKILL.md`

### 階段 2：能力編排與可視化 (Q1 2026)
**目標**：提供圖形化界面編輯能力，並強化編譯器的邏輯處理。

- [ ] **Capability Builder (GUI)**
  - [ ] 拖拽式節點編輯 (Nodes & Edges)
  - [ ] 屬性面板 (Properties Panel) - 支援條件分支與滿足條件設定
  - [ ] 即時編譯預覽
- [ ] **進階編譯器功能**
  - [ ] 條件分支 (Conditional Branching) 處理
  - [ ] 循環 (Loop) 邏輯編譯
  - [ ] 狀態恢復 (Checkpointing) 整合
- [ ] **多 Agent 協作**
  - [ ] 定義不同 Agent 的職責邊界
  - [ ] 跨 Agent 的上下文傳遞

### 階段 3：語義匹配與自適應 (Q2 2026)
**目標**：利用 LLM 進行語義層級的能力匹配，減少人工配置。

- [ ] **Semantic Skill Discovery**
  - [ ] 基於向量搜尋的 Skill 推薦
  - [ ] 自動生成 `contract.yaml`
- [ ] **Adaptive Graph**
  - [ ] 根據執行結果動態調整路徑
  - [ ] 自動修復失敗的節點
- [ ] **能力測量與評估**
  - [ ] 建立能力執行成功率指標
  - [ ] 自動優化 Prompt 模板

---

## 🎯 核心問題：何謂「能力」(Capability)？

### 開放問題 (Open Questions)

```
Q1: 能力 ≠ 工作流？差異是什麼？
Q2: 能力可以被「測量」嗎？如何衡量？
Q3: 能力可以被「組合」嗎？組合邏輯是什麼？
Q4: 能力可以被「抽象」嗎？抽象層次有幾層？
Q5: 能力可以被「驗證」嗎？正確性如何定義？
Q6: 為什麼不喜歡 KG？因為 KG 無法描述 Skill 重用次數、條件分支與滿足條件。
```

### 工作假設 (Working Hypothesis)

```
Capability = Graph + Contracts + Semantics + Execution Policy

其中：
• Graph       = 結構（節點、邊、拓撲）
• Contracts   = 約束（前置、後置、不變式）
• Semantics   = 語義（意圖、領域、上下文）
• Policy      = 策略（重試、超時、回退）
```

---

## 🏗️ 架構探索：我們在建什麼？

```
┌─────────────────────────────────────────────────────────────────────┐
│                    傳統 Agent 框架位置                               │
│                                                                      │
│    User ──► [LangGraph/AutoGen] ──► LLM ──► Tools                   │
│                     ↑                                                │
│              狀態機在這裡                                             │
│              (Agent 內部)                                            │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                    我們的架構位置                                     │
│                                                                      │
│    User ──► [Capability Layer] ──► Agent (Copilot) ──► Tools        │
│                     ↑                                                │
│              結構在這裡                                               │
│              (Agent 外部)                                            │
│              Agent 是黑盒執行者                                       │
└─────────────────────────────────────────────────────────────────────┘
```

### 關鍵洞察

> 我們不是在做 Agent 編排，而是在做 **「給 Agent 的指令結構化」**

---

## � 核心約束：Agent 外層作業

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        實際系統約束                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   ┌───────────────────┐                    ┌───────────────────┐    │
│   │  Our Software     │    唯一通道        │    Copilot        │    │
│   │  (具象化能力)      │ ═══════════════► │    (黑盒 Agent)    │    │
│   │                   │   AGENTS.md        │                   │    │
│   │  • Graph          │   .prompt.md       │   讀取文字        │    │
│   │  • Contract       │   (純文字!)        │   做出行動        │    │
│   │  • Policy         │                    │                   │    │
│   └───────────────────┘                    └───────────────────┘    │
│                                                                      │
│   具象化 ────────────────────────────────► 抽象化                   │
│   (結構、圖、契約)                          (Markdown 文字)          │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 核心矛盾與解決

```text
我們想要：結構化、可驗證、可視化的「能力」表示
Agent 能讀：純文字 Markdown

解決方案：結構 ──編譯──► 文字 ──通道──► Agent
```

### 💡 重新定義：Capability = Prompt 的元表示

```text
┌─────────────────────────────────────────────────────────────────────┐
│                                                                      │
│   我們不是在「執行」能力，而是在「編譯」能力成 Prompt                 │
│                                                                      │
│   ┌─────────────┐      ┌─────────────┐      ┌─────────────┐        │
│   │ Capability  │ ───► │   Prompt    │ ───► │  Markdown   │        │
│   │   Graph     │      │  Compiler   │      │   Output    │        │
│   │ (元表示)    │      │  (編譯器)   │      │ (給 Agent)  │        │
│   └─────────────┘      └─────────────┘      └─────────────┘        │
│                                                                      │
│   類比：                                                             │
│   TypeScript ──► tsc ──► JavaScript                                 │
│   Capability ──► compiler ──► Prompt Markdown                       │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 「軟體具象化」的真正目的

| 目的 | 說明 | 最終輸出 |
|------|------|----------|
| **設計時驗證** | 檢查流程邏輯、契約一致性 | 無（內部用） |
| **視覺化編輯** | GUI 拖拉、連線 | 無（內部用） |
| **版本管理** | 追蹤能力演進 | 無（內部用） |
| **Prompt 編譯** | 把結構轉成文字 | ✅ `.prompt.md` |

> **結論：具象化是為了「管理」和「編譯」，不是為了「執行」！**

---

## �📊 現有系統可融入分析

| 系統 | 特性 | 可借鑒 | 融入可能性 |
|------|------|--------|-----------|
| **Petri Net** | 並發、同步、資源 | Token-based 執行語義 | ⭐⭐⭐ 高 |
| **Statecharts** | 層次狀態、歷史 | 嵌套狀態機 | ⭐⭐ 中 |
| **BPMN** | 業務流程標準 | Gateway, Event | ⭐⭐ 中 |
| **Activity Diagram** | UML 標準 | Fork/Join/Decision | ⭐⭐ 中 |
| **Dataflow** | 數據驅動 | 管線式處理 | ⭐⭐⭐ 高 |
| **Knowledge Graph** | 語義網路 | 實體關係 | ⭐⭐⭐ 高 |
| **Process Algebra** | 形式化驗證 | CSP/CCS 語義 | ⭐ 低 (學術) |

### 融入策略

```yaml
Phase 1: Capability Graph (基礎 DAG)
  └─ 借鑒: Activity Diagram (控制流)

Phase 2: + 數據流
  └─ 借鑒: Dataflow (數據管線)

Phase 3: + 並發模型
  └─ 借鑒: Petri Net (Token 語義)

Phase 4: + 語義層
  └─ 借鑒: Knowledge Graph (意圖路由)
```

---

## 🔣 符號統一問題

### 目前符號系統 (v0.5.x)

```python
# 節點類型
class NodeType(Enum):
    SKILL = "skill"              # 技能節點
    TOOL = "tool"                # 工具調用
    DECISION = "control.decision" # 分支
    LOOP = "control.loop"        # 循環
    ABSTRACT = "abstract"        # 抽象節點

# 邊類型
class EdgeType(Enum):
    SEQUENCE = "sequence"        # 順序
    CONDITIONAL = "conditional"  # 條件
    OPTIONAL = "optional"        # 可選
```

### 符號統一方向

```
┌─────────────────────────────────────────────────────────────────────┐
│                         符號統一框架 (提案)                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  1. 節點符號 (Node Symbols)                                          │
│     ○ = 普通節點 (Skill/Tool)                                        │
│     ◇ = 決策節點 (Decision)                                          │
│     □ = 抽象節點 (Abstract) - 執行時綁定                              │
│     ◎ = 複合節點 (Composite) - 嵌套子圖                              │
│     ● = 終端節點 (Terminal)                                          │
│                                                                      │
│  2. 邊符號 (Edge Symbols)                                            │
│     ─→ = 控制流 (Control Flow)                                       │
│     ═> = 數據流 (Data Flow)                                          │
│     ╌→ = 條件邊 (Conditional)                                        │
│     ⋯> = 可選邊 (Optional)                                           │
│                                                                      │
│  3. 契約符號 (Contract Symbols)                                       │
│     ⊢ = 前置條件 (Precondition)                                      │
│     ⊣ = 後置條件 (Postcondition)                                     │
│     ⊨ = 不變式 (Invariant)                                           │
│                                                                      │
│  4. 執行符號 (Execution Symbols)                                      │
│     ⊕ = 並行分支 (Fork)                                              │
│     ⊗ = 並行合併 (Join)                                              │
│     ↻ = 循環 (Loop)                                                  │
│     ⟲ = 重試 (Retry)                                                 │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🔷 抽象層設計

### 目前三層架構

```
Layer 3: Capability (能力)
Layer 2: Skill (技能)
Layer 1: Tool (工具)
```

### 擴展提案：五層架構

```
┌─────────────────────────────────────────────────────────────────────┐
│                         五層抽象架構 (提案)                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  Layer 5: INTENT (意圖層) 🆕                                         │
│  ├─ "寫一篇報告" / "部署應用" / "代碼審查"                           │
│  ├─ 最高層抽象，接近自然語言                                         │
│  └─ 一個意圖可對應多個能力                                           │
│                                                                      │
│  Layer 4: CAPABILITY (能力層)                                        │
│  ├─ 結構化的執行圖                                                   │
│  ├─ 包含契約、策略、語義                                             │
│  └─ 一個能力 = 多個技能的編排                                        │
│                                                                      │
│  Layer 3: SKILL (技能層)                                             │
│  ├─ 可重用的操作單元                                                 │
│  ├─ 有清晰的輸入/輸出契約                                            │
│  └─ 一個技能可使用多個工具                                           │
│                                                                      │
│  Layer 2: TOOL (工具層)                                              │
│  ├─ MCP Tools / VS Code APIs                                         │
│  ├─ 確定性的 API 調用                                                │
│  └─ 最低層抽象                                                       │
│                                                                      │
│  Layer 1: RUNTIME (執行時層) 🆕                                      │
│  ├─ 實際的執行環境                                                   │
│  ├─ 文件系統、網路、記憶體                                           │
│  └─ 資源管理、狀態追蹤                                               │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 層間關係

```
Intent ──1:N──► Capability ──1:N──► Skill ──1:N──► Tool
                                                      │
                                                      ▼
                                                   Runtime
```

---

## 📅 研究路線圖 (Research Roadmap)

### v0.5.x - 基礎驗證 (現在)

```yaml
狀態: 🚧 進行中
目標: 驗證 Neuro-Symbolic 架構可行性

完成:
  - [x] DDD 三層架構 (Domain/Application/Infrastructure)
  - [x] Capability Graph 基礎實現
  - [x] 抽象節點 (Abstract Node) 概念
  - [x] MCP Server 原型

進行中:
  - [ ] 契約系統原型 (Contract System)
  - [ ] 符號統一初版

開放問題:
  - 契約語言用什麼？(YAML? DSL? 形式化?)
  - 抽象節點解析策略？(規則? 學習?)
```

### v0.6.x - 符號系統 (Q1 2025)

```yaml
狀態: 📋 計劃
目標: 建立統一的符號表示系統

研究問題:
  - R1: 節點類型的完整分類
  - R2: 邊語義的形式化定義
  - R3: 契約語言設計
  - R4: 執行語義定義

實驗:
  - [ ] 符號 DSL 設計與實現
  - [ ] 圖序列化格式 (JSON? YAML? 自定義?)
  - [ ] 符號可視化原型

產出:
  - 符號系統設計文檔
  - DSL 參考實現
  - 測試案例集
```

### v0.7.x - 數據流擴展 (Q1 2025)

```yaml
狀態: 📋 計劃
目標: 從純控制流擴展到數據流

研究問題:
  - R5: 控制流 vs 數據流的統一表示
  - R6: 數據依賴如何表達？
  - R7: 類型系統需要嗎？

實驗:
  - [ ] 數據流邊類型
  - [ ] 數據轉換節點
  - [ ] 管線式執行模型

借鑒:
  - Apache Beam (Dataflow)
  - TensorFlow Graph
  - Unix Pipes
```

### v0.8.x - 並發模型 (Q2 2025)

```yaml
狀態: 📋 計劃
目標: 引入並發執行能力

研究問題:
  - R8: 並發語義如何定義？
  - R9: 同步點如何表達？
  - R10: 資源競爭如何處理？

實驗:
  - [ ] Fork/Join 節點
  - [ ] 同步屏障 (Barrier)
  - [ ] 並發執行器原型

借鑒:
  - Petri Net (Token 語義)
  - Go Channels
  - Actor Model
```

### v0.9.x - 語義層 (Q2 2025)

```yaml
狀態: 📋 計劃
目標: 加入語義理解能力

研究問題:
  - R11: 意圖如何表示？
  - R12: 領域知識如何編碼？
  - R13: 語義路由如何實現？

實驗:
  - [ ] 意圖分類器
  - [ ] 領域本體 (Ontology)
  - [ ] 語義匹配引擎

借鑒:
  - Knowledge Graph
  - OWL/RDF
  - Intent Classification (NLU)
```

### v1.0.x - 整合與驗證 (Q3 2025)

```yaml
狀態: 📋 遠期
目標: 整合所有組件，完整驗證

驗證目標:
  - V1: 能力定義的完整性
  - V2: 符號系統的一致性
  - V3: 執行模型的正確性
  - V4: 實用性評估

產出:
  - 完整的理論框架
  - 參考實現
  - 評估報告
  - 論文草稿 (?)
```

---

## 🧪 實驗追蹤

| ID | 實驗名稱 | 狀態 | 結論 |
|----|----------|------|------|
| E01 | Prompt Files 機制 | ✅ | 可行，但有限制 |
| E02 | DDD + Python Engine | ✅ | 結構清晰 |
| E03 | MCP Server 整合 | ✅ | 可用 |
| E04 | 抽象節點原型 | 🚧 | 待驗證 |
| E05 | 契約語言設計 | 📋 | - |
| E06 | 數據流擴展 | 📋 | - |
| E07 | 並發模型 | 📋 | - |
| E08 | 語義路由 | 📋 | - |

---

## �️ Prompt Compiler 實作方案

> 基於「Agent 外層作業」約束，我們需要一個將結構化能力「編譯」成純文字的工具鏈

### 核心架構

```text
┌────────────────────────────────────────────────────────────┐
│                Capability Definition (DSL)                  │
│    YAML/JSON/textX 定義結構化的能力描述                      │
└────────────────────┬───────────────────────────────────────┘
                     │
                     ▼
┌────────────────────────────────────────────────────────────┐
│              Prompt Compiler (編譯器)                       │
│    Graph 解析 → 拓撲排序 → 模板渲染 → 輸出 Markdown          │
└────────────────────┬───────────────────────────────────────┘
                     │
                     ▼
┌────────────────────────────────────────────────────────────┐
│              Output: .prompt.md / AGENTS.md                 │
│    純文字 Prompt，由 Copilot Agent 讀取                     │
└────────────────────────────────────────────────────────────┘
```

### 推薦工具套件

| 層次 | 功能 | 推薦工具 | Stars | 說明 |
|------|------|----------|-------|------|
| **DSL 定義** | 自定義語法解析 | [textX](https://github.com/textX/textX) | 832★ | Python 純實作，可定義 DSL 語法並生成 AST |
| **圖處理** | DAG 建模、拓撲排序 | `networkx` | - | Python 標準庫級別，支援 DAG 驗證和遍歷 |
| **模板引擎** | 結構 → 文字 | [Jinja2](https://github.com/pallets/jinja) | 11.3K★ | 業界標準，已被 Prompty 採用 |
| **Prompt 格式** | 標準化 Prompt 資產 | [Prompty](https://github.com/microsoft/prompty) | - | 微軟官方，VS Code 整合，YAML frontmatter + template |
| **視覺化** | 圖編輯器 UI | [React Flow](https://github.com/xyflow/xyflow) | 34.4K★ | 用於 VS Code Extension 的圖編輯 UI |

### 相關 Prompt Engineering 專案

| 專案 | 定位 | 可借鑒 |
|------|------|--------|
| [microsoft/prompty](https://github.com/microsoft/prompty) | Prompt 資產格式標準 | YAML frontmatter + Jinja2 模板 |
| [guidance-ai/guidance](https://github.com/guidance-ai/guidance) | 結構化生成 + 模板 | 約束語法、Token 控制 |
| [stanfordnlp/dspy](https://github.com/stanfordnlp/dspy) | 宣告式 Prompt 編程 | 編程而非提示的理念 |
| [dottxt-ai/outlines](https://github.com/dottxt-ai/outlines) | 結構化輸出保證 | 型別驅動的輸出約束 |

### MVP 實作計劃

```yaml
Phase 1: Capability YAML Schema (v0.5.x)
  - 定義 Capability YAML 結構
  - 支援 skills 列表、flow 類型、contracts
  - 暫不使用 textX（避免過早優化）

Phase 2: YAML → Graph 解析器 (v0.5.x)
  - 使用 PyYAML 解析
  - 轉換為 networkx DAG
  - 驗證圖合法性（無環、連通）

Phase 3: Graph → Markdown 編譯器 (v0.6.x)
  - 使用 Jinja2 渲染模板
  - 拓撲排序決定步驟順序
  - 輸出 .prompt.md 格式

Phase 4: VS Code Extension 整合 (v0.6.x)
  - 編輯 YAML 時自動編譯
  - 預覽生成的 Prompt
  - 錯誤提示與驗證
```

---

## 🚀 架構升級：Runtime MCP 動態組裝 (v0.6.x)

> **重大決策**：從「靜態編譯」升級為「Runtime MCP 動態組裝」

### 問題：靜態編譯的局限

```text
原架構（靜態編譯）:

  [YAML] ──► [Compiler] ──► [.prompt.md 檔案] ← 離線產生
                                   │
                                   ▼
  用戶輸入 ──► Agent 自己判斷要不要讀 ← ⚠️ 可能跳過！
```

問題：
- Agent 可能「自作聰明」不讀 prompt 檔案
- Router 邏輯只是「建議」，Agent 可能不遵守
- 無法根據 runtime context 動態調整

### 解決方案：Runtime MCP 動態組裝

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  Phase 1: 強制入口                                                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  用戶輸入對話                                                               │
│       │                                                                     │
│       ▼                                                                     │
│  VS Code 自動載入 AGENTS.md  ← Copilot 內建機制（強制）                     │
│       │                                                                     │
│       ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ AGENTS.md 內容：                                                     │   │
│  │                                                                      │   │
│  │ "⚠️ 能力啟動規則：                                                   │   │
│  │  當偵測到用戶意圖符合任何能力觸發條件時，                             │   │
│  │  你【必須】先呼叫 mcp_capability_router.activate() 取得執行指令，    │   │
│  │  【禁止】自行判斷或跳過此步驟。"                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Phase 2: MCP 呼叫                                                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  Agent 呼叫 MCP Tool:                                                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ mcp_capability_router.activate({                                     │   │
│  │   intent: "學音樂",                                                  │   │
│  │   user_input: "我想要學音樂請教我",                                   │   │
│  │   context: { ... }                                                   │   │
│  │ })                                                                   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Phase 3: MCP Server 處理                                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  capability-router MCP Server                                        │   │
│  │                                                                      │   │
│  │  1. Intent Parser    → 解析意圖                                      │   │
│  │  2. Router Logic     → 決定走哪個 Capability                         │   │
│  │  3. YAML Assembler   → 動態組裝能力 YAML                             │   │
│  │  4. Compiler         → YAML → .prompt.md                             │   │
│  │  5. 寫入檔案         → .claude/prompts/generated/{id}.prompt.md      │   │
│  │                                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  回傳 JSON：                                                                │
│  {                                                                          │
│    "success": true,                                                         │
│    "prompt_file": ".claude/prompts/generated/music-teaching.prompt.md",    │
│    "capability_id": "music-teaching",                                      │
│    "instruction": "請立即使用 read_file 讀取上述 prompt_file 並執行"        │
│  }                                                                          │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Phase 4: 強制讀取 Prompt（三重保險）                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  保險 1: AGENTS.md 規則                                                     │
│    "收到 capability_router 回傳後，【必須】立即讀取 prompt_file"            │
│                                                                             │
│  保險 2: MCP 回傳包含明確指令                                               │
│    instruction: "請立即使用 read_file 讀取上述 prompt_file 並執行"          │
│                                                                             │
│  保險 3: Prompt 檔案自帶執行指令                                            │
│    "# ⚠️ 你正在執行能力，請依序完成以下步驟，【禁止】跳過"                  │
│                                                                             │
│       │                                                                     │
│       ▼                                                                     │
│  Agent 執行 read_file() → 讀取 prompt → 執行後續 Skills                     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### MCP Server 設計

```yaml
# capability-router MCP Server
name: capability-router
version: "1.0"
description: 能力路由與動態組裝服務

tools:
  - name: activate
    description: 啟動能力 - 解析意圖、路由、組裝 Prompt
    input:
      intent: string        # 用戶意圖關鍵詞
      user_input: string    # 完整用戶輸入
      context: object       # 可選的額外上下文
    output:
      success: boolean
      prompt_file: string   # 生成的 prompt 檔案路徑
      capability_id: string # 啟動的能力 ID
      instruction: string   # 給 Agent 的明確指令

  - name: list_capabilities
    description: 列出所有可用能力
    output:
      capabilities: array   # 能力清單及觸發條件

  - name: get_capability_status
    description: 取得能力執行狀態
    input:
      capability_id: string
    output:
      status: string
      checkpoint: object
```

### 架構比較

| 面向 | 靜態編譯 | Runtime MCP 動態組裝 |
| ---- | ---- | ---- |
| Prompt 產生時機 | 編譯時 (離線) | Runtime (動態) |
| Router 邏輯執行者 | Agent (可能不遵守) | MCP Server (確定性) |
| Context 感知 | ❌ 困難 | ✅ 容易 |
| Agent 讀取保證 | ❌ 只能「建議」 | ✅ 三重保險機制 |
| 可追蹤性 | ❌ 無法追蹤 | ✅ MCP 回傳 JSON 可記錄 |

### 範例：Capability DSL (提案)

```yaml
# .claude/capabilities/write-report/capability.yaml
capability: write-report
description: 撰寫文獻報告的能力
version: "1.0"

skills:
  - id: literature-search
    params:
      query: "{{topic}}"
      limit: 20
  - id: pdf-reader
    depends_on: [literature-search]
  - id: note-writer
    depends_on: [pdf-reader]
  - id: report-formatter
    depends_on: [note-writer]

flow: sequence

contracts:
  preconditions:
    - "topic 必須為非空字串"
  postconditions:
    - "產生 reports/*.md 檔案"
```

### 編譯輸出範例

```markdown
# write-report

撰寫文獻報告的能力

## 前置條件
- topic 必須為非空字串

## 執行步驟

### Step 1: literature-search
讀取 `.claude/skills/literature-search/SKILL.md` 並依照指引執行
- 參數: query={{topic}}, limit=20

### Step 2: pdf-reader
讀取 `.claude/skills/pdf-reader/SKILL.md` 並依照指引執行
- 依賴: literature-search 完成

### Step 3: note-writer
讀取 `.claude/skills/note-writer/SKILL.md` 並依照指引執行
- 依賴: pdf-reader 完成

### Step 4: report-formatter
讀取 `.claude/skills/report-formatter/SKILL.md` 並依照指引執行
- 依賴: note-writer 完成

## 後置條件
- 產生 reports/*.md 檔案
```

---

## 🎵 設計案例：音樂學習助手

> 這個完整案例展示了 Intent → Router → Capability → Skill → Tool 的完整架構

### 場景描述

```
用戶輸入: "我想要學音樂請教我"

系統需要:
├─► 路徑 A (教學能力)
│   └─► 查詢教材 → 建構樂譜 → 找 YouTube 教學
│   └─► 輸出: 樂譜 + 說明 + 教學影片
│
└─► 路徑 B (Demo能力)
    └─► 反問確認類型 → 搜尋匹配
    └─► 輸出: Spotify 播放連結
```

### 流程圖

```text
                          ┌─────────────────────────────┐
                          │  User Input                 │
                          │  "我想要學音樂請教我"        │
                          └─────────────┬───────────────┘
                                        │
                                        ▼
                          ┌─────────────────────────────┐
                          │  Intent Parser              │
                          │  (意圖解析)                  │
                          └─────────────┬───────────────┘
                                        │
                           ┌────────────┴────────────┐
                           │ Router ◇ (路由決策)      │
                           └────────────┬────────────┘
                                        │
               ┌────────────────────────┼────────────────────────┐
               │                        │                        │
               ▼                        ▼                        ▼
    ┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
    │ 教學能力         │     │ Demo能力        │     │ 其他能力...     │
    │ (music-teaching)│     │ (music-demo)    │     │                 │
    └────────┬────────┘     └────────┬────────┘     └─────────────────┘
             │                       │
             ▼                       ▼
    ┌─────────────────┐     ┌─────────────────┐
    │ 查詢教材 Skill   │     │ 通用反問 Skill   │
    │ (search-materials)│   │ (clarify-type)  │
    └────────┬────────┘     └────────┬────────┘
             │                       │
             ▼                       ▼
    ┌─────────────────┐     ┌─────────────────┐
    │ 建構樂譜 Skill   │     │ API Match Skill │
    │ (sheet-builder) │     │ (api-matcher)   │
    └────────┬────────┘     └────────┬────────┘
             │                       │
             ▼                       ▼
    ┌─────────────────┐     ┌─────────────────────┐
    │ YouTube Match   │     │ Spotify Tool        │
    │ (youtube-api)   │     │ → 播放 Demo 音樂    │
    └────────┬────────┘     └─────────────────────┘
             │
    ┌────────┴────────┐
    │                 │
    ▼                 ▼
┌──────────┐  ┌──────────────┐
│ YouTube  │  │ 樂譜輸出     │
│ 教學影片  │  │ + 說明文字   │
└──────────┘  └──────────────┘
```

### YAML 表達 (GUI 產生器會生成)

```yaml
# music-learning-assistant.yaml
intent: music-learning
description: 音樂學習助手 - 根據用戶需求提供教學或Demo

# 路由規則 - 決定走哪個能力
router:
  type: llm-classify  # 用 LLM 分類意圖
  options:
    - capability: music-teaching
      triggers: ["學", "教", "怎麼彈", "入門", "教程"]
    - capability: music-demo
      triggers: ["聽", "播放", "推薦", "demo", "範例"]

capabilities:
  # ═══════════════════════════════════════════════
  # 能力 1: 音樂教學
  # ═══════════════════════════════════════════════
  - id: music-teaching
    description: 導出教學能力
    flow: sequence
    
    skills:
      - id: search-materials
        description: 查詢教材
        tool: web-search
        params:
          query: "{{instrument}} 入門教程"
          
      - id: build-sheet
        description: 建構樂譜及教材
        tool: sheet-generator
        depends_on: [search-materials]
        params:
          difficulty: "{{level}}"
          
      - id: match-youtube
        description: 找尋對應 YouTube 教學
        tool: youtube-api
        depends_on: [build-sheet]
        params:
          query: "{{instrument}} {{song}} tutorial"
          
    output:
      format: structured
      includes:
        - sheet_music: "from build-sheet"
        - explanation: "generated"
        - youtube_links: "from match-youtube"

  # ═══════════════════════════════════════════════
  # 能力 2: 音樂 Demo
  # ═══════════════════════════════════════════════
  - id: music-demo
    description: 音樂Demo能力
    flow: sequence
    
    skills:
      - id: clarify-type
        description: 通用反問確認類型
        tool: llm-clarify
        params:
          questions:
            - "您想聽什麼類型的音樂？(古典/流行/爵士...)"
            - "有特定的歌曲或藝人嗎？"
            
      - id: match-spotify
        description: API找尋及match
        tool: spotify-api
        depends_on: [clarify-type]
        params:
          genre: "{{clarified_genre}}"
          artist: "{{clarified_artist}}"
          
    output:
      format: action
      action: play-spotify
      data: "from match-spotify"

# 共用的 Skills (可被多個能力引用)
shared_skills:
  - id: api-matcher
    description: 通用 API 找尋及 match
    params:
      - api_type: string
      - query: string
```

### 編譯後的 Prompt (給 Copilot 讀)

```markdown
# music-learning-assistant

音樂學習助手 - 根據用戶需求提供教學或Demo

## 意圖路由

當用戶提到音樂學習相關請求時：
1. 如果包含「學」「教」「怎麼彈」「入門」「教程」→ 執行 **教學能力**
2. 如果包含「聽」「播放」「推薦」「demo」「範例」→ 執行 **Demo能力**

---

## 能力 A: 音樂教學 (music-teaching)

### Step 1: 查詢教材
使用網頁搜尋工具，查詢「{樂器} 入門教程」

### Step 2: 建構樂譜及教材  
依據 Step 1 結果，使用樂譜生成工具產生適合難度的樂譜

### Step 3: 找尋 YouTube 教學
搜尋「{樂器} {曲目} tutorial」，取得相關教學影片

### 輸出格式
提供：
- 📄 樂譜 (圖片或連結)
- 📝 說明文字
- 🎬 YouTube 教學影片連結

---

## 能力 B: 音樂 Demo (music-demo)

### Step 1: 確認類型
詢問用戶：
- 您想聽什麼類型的音樂？(古典/流行/爵士...)
- 有特定的歌曲或藝人嗎？

### Step 2: 搜尋並播放
使用 Spotify API 搜尋並提供播放連結

### 輸出格式
提供 Spotify 播放連結
```

### 案例揭示的架構元素

| 概念 | 在案例中的體現 | 設計意義 |
|------|---------------|----------|
| **Intent (意圖)** | "學音樂" | 最高層抽象，接近自然語言 |
| **Router (路由)** | 根據關鍵詞分流 | 新節點類型：決策路由 ◇ |
| **Capability (能力)** | 教學能力、Demo能力 | 可獨立執行的完整流程 |
| **Skill (技能)** | 查詢教材、建構樂譜 | 可重用的操作單元 |
| **Tool (工具)** | YouTube API、Spotify API | 最底層的實際調用 |
| **Shared Skill** | `api-matcher` | 跨能力共用，避免重複 |
| **Clarify Skill** | 通用反問 | 新技能類型：收集更多資訊 |

### 需要新增的設計元素

```yaml
新節點類型:
  - intent-parser: 意圖解析節點
  - router: 路由決策節點 (類似 Switch/Case)
  - clarify: 反問澄清節點

新機制:
  - shared_skills: 跨能力共用技能
  - output.format: 輸出格式定義
  - router.triggers: 關鍵詞觸發規則
```

### GUI 編輯器概念圖

```text
┌─────────────────────────────────────────────────────────────────────┐
│  Capability Editor: music-learning-assistant                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌─────────┐                                                        │
│  │ Intent  │◄─── "學音樂" ───┐                                      │
│  │ Parser  │                  │                                      │
│  └────┬────┘                  │                                      │
│       │                       │                                      │
│       ▼                       │                                      │
│  ┌─────────┐                  │                                      │
│  │ Router  │──────────────────┤                                      │
│  │   ◇     │                  │                                      │
│  └────┬────┘                  │                                      │
│       │                       │                                      │
│   ┌───┴───┐                   │  ┌──────────────────────────────┐   │
│   │       │                   │  │ Properties Panel             │   │
│   ▼       ▼                   │  ├──────────────────────────────┤   │
│ ┌───┐   ┌───┐                 │  │ Selected: Router             │   │
│ │ ○ │   │ ○ │                 │  │ Type: llm-classify           │   │
│ │教學│   │Demo│                │  │ Options:                     │   │
│ └─┬─┘   └─┬─┘                 │  │  - music-teaching: 學,教...  │   │
│   │       │                   │  │  - music-demo: 聽,播放...    │   │
│   ▼       ▼                   │  └──────────────────────────────┘   │
│ ┌───┐   ┌───┐                 │                                      │
│ │...│   │...│                 │                                      │
│                               │                                      │
│  [+ Add Node] [+ Add Edge]    │  [Save YAML] [Compile to Prompt]    │
│                               │                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📖 參考資源

### 理論基礎

- [Petri Nets](https://en.wikipedia.org/wiki/Petri_net) - 並發系統建模
- [Statecharts](https://statecharts.dev/) - 層次狀態機
- [Design by Contract](https://en.wikipedia.org/wiki/Design_by_contract) - 契約式設計
- [Neuro-Symbolic AI](https://arxiv.org/abs/2012.05876) - 神經符號 AI

### 相關專案

- [IBM LNN](https://github.com/IBM/LNN) - Logical Neural Networks
- [LangGraph](https://github.com/langchain-ai/langgraph) - Agent 狀態圖
- [Temporal](https://temporal.io/) - 工作流引擎
- [Prefect](https://www.prefect.io/) - 數據管線
- [microsoft/prompty](https://github.com/microsoft/prompty) - Prompt 資產標準
- [guidance-ai/guidance](https://github.com/guidance-ai/guidance) - 結構化生成
- [stanfordnlp/dspy](https://github.com/stanfordnlp/dspy) - 宣告式 Prompt 編程
- [dottxt-ai/outlines](https://github.com/dottxt-ai/outlines) - 結構化輸出

### 標準規範

- [BPMN 2.0](https://www.omg.org/spec/BPMN/2.0/) - 業務流程建模
- [UML Activity Diagram](https://www.uml-diagrams.org/activity-diagrams.html)
- [MCP Protocol](https://modelcontextprotocol.io/) - 模型上下文協議

---

## ⚠️ 風險與挑戰

| 風險 | 影響 | 緩解策略 |
|------|------|----------|
| 過度抽象 | 實用性下降 | 每階段保持可執行原型 |
| 符號爆炸 | 複雜度失控 | 最小可行符號集 |
| 學術化傾向 | 脫離實際需求 | 持續與實際場景對接 |
| 範圍蔓延 | 無法完成 | 嚴格的階段目標 |

---

## 📝 決策記錄

| 日期 | 決策 | 原因 |
|------|------|------|
| 2024-12-20 | 採用 Prompt Files 機制 | VS Code 原生支援 |
| 2024-12-22 | Python DDD 架構 | 類型安全 + 測試友好 |
| 2024-12-23 | Neuro-Symbolic 定位 | 區別於 LangGraph 等 |
| 2024-12-23 | 研究導向路線圖 | 探索性專案 |
| 2024-12-23 | **Prompt Compiler 定位** | Agent 外層約束，唯一通道是純文字 |
| 2024-12-23 | 具象化為編譯非執行 | 我們不執行能力，而是編譯成 Prompt |
