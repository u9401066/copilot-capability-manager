# Active Context

> 📌 此檔案記錄當前工作焦點，每次工作階段開始時檢視，結束時更新。

## 🎯 當前焦點

- 完成 `MVP-SPEC.md` 的最終審查與架構一致性修正
- 確立 Capability-Centric 架構，捨棄實體檔案移動的 Skill Bank 方案
- 準備 Git 提交並進入實作階段

## 📝 進行中的變更

| 檔案 | 變更內容 |
|------|----------|
| `docs/MVP-SPEC.md` | 修正衝突、新增機制詳解、安全規範與實作優先級 |
| `memory-bank/` | 更新進度與上下文以符合最新架構決策 |

## ⚠️ 待解決

- 清理舊有的 Skill Bank 相關程式碼 (Python & TS)
- 實作 `contract.yaml` 的解析邏輯

## 💡 重要決定

- **Capability-Centric**：Skill 檔案夾 (\`.claude/skills/\`) 保持穩定，不進行刪除或移動。
- **動態編譯**：透過 \`PromptCompiler\` 將當前步驟所需的 Skill 內容動態注入 \`AGENTS.md\`。
- **抽象節點**：支援透過標籤與契約自動匹配最適 Skill。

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

1. Git Commit & Push (Branch: \`feat/mvp-spec-final\`)
2. 實作 \`SkillRegistry\` 核心邏輯
3. 實作 \`PromptCompiler\` 基礎原型

---
*Last updated: 2026-01-05*
