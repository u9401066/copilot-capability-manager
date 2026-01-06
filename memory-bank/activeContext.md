# Active Context

> 📌 此檔案記錄當前工作焦點，每次工作階段開始時檢視，結束時更新。

## 🎯 當前焦點

- 完成 DDD 架構重構與測試驗證
- Python 引擎採用 Domain-Driven Design 分層架構
- TypeScript Bridge 與 VS Code Extension 整合完成
- 程式碼品質優化 (Ruff + Pytest 100%)

## Current Goals

- ## 2026-01-06 擴充套件穩定性與功能強化 (v0.1.14)
- ### 已完成
- - ✅ 修復 Webview CSP 限制問題 (移除所有 onclick)
- - ✅ 解決視覺化編輯器載入卡住問題
- - ✅ 實作 Skill 啟用 (Activate) / 停用 (Deactivate) 流程
- - ✅ 修正 MCP Tools 互動邏輯與命令參數型別相容性
- - ✅ DDD 四層架構 (Domain/Application/Infrastructure/Runtime)
- - ✅ Pytest 9/9 測試通過
- - ✅ TypeScript Extension 編譯成功
- - ✅ 文件更新 (CHANGELOG.md, progress.md)
- ### 待辦
- - MCP Server `_execute_capability` 需要 DDD 重構
- - Tool 參數設定 UI
- - 整合 E2E 測試驗證 Extension UI

## 📝 進行中的變更

| 檔案                         | 變更內容                                                     |
|------------------------------|--------------------------------------------------------------|
| `src/capability_engine/`     | 完成 DDD 分層重構 (Domain/Application/Infrastructure/Runtime) |
| `tests/`                     | 新增 E2E 測試與 DDD 單元測試                                   |
| `extension/src/services/`    | 修復 TS 編譯錯誤，更新 Bridge 與 Service                       |

## ⚠️ 待解決

- Mypy 模組路徑衝突 (功能正常，需配置優化)
- Ruff 剩餘 130 處警告 (主要為中文文檔與風格建議)

## 💡 重要決定

- **DDD 架構**：Domain (聚合根 CapabilityGraph) → Application (Use Cases) → Infrastructure (CLI/MCP)
- **測試策略**：E2E + 單元測試雙重驗證，確保核心邏輯正確
- **程式碼整潔**：移除舊版冗餘檔案 (adaptive.py, fallback.py, graph.py, resolver.py)
- **JIT 注入模式**：透過 CLI subcommands 動態更新 AGENTS.md

## 📁 相關檔案

\`\`\`
docs/
└── MVP-SPEC.md             # 核心規格書 (已完成審查)
.claude/
├── skills/                 # 穩定區 (200+ Skills)
└── capabilities/           # 動態區 (Capability Graphs)
.ccm/                       # 系統生成空間 (State, Compiled Prompts)
\`\`\`

## 🔜 下一步

1. Git Commit & Push
2. 測試 VS Code Extension UI 執行流程
3. 驗證 AGENTS.md 動態更新機制
4. 完善錯誤處理與日誌記錄

---

Last updated: 2026-01-05
