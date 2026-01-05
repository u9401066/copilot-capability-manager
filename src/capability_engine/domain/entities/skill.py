from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class SkillContract:
    id: str
    version: str
    semantic_tags: dict[str, list[str]] = field(default_factory=dict)
    triggers: dict[str, Any] = field(default_factory=dict)
    inputs: list[dict[str, Any]] = field(default_factory=list)
    outputs: list[dict[str, Any]] = field(default_factory=list)
    completion_conditions: dict[str, list[str]] = field(default_factory=dict)
    tools: dict[str, list[str]] = field(default_factory=dict)

@dataclass
class Skill:
    id: str
    path: Path
    skill_md_path: Path
    contract_path: Path | None = None
    contract: SkillContract | None = None

    @property
    def name(self) -> str:
        return self.id.replace("-", " ").title()

    def get_content(self) -> str:
        """讀取 SKILL.md 的內容"""
        if self.skill_md_path.exists():
            return self.skill_md_path.read_text(encoding="utf-8")
        return ""
