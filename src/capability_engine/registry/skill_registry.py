import logging
from pathlib import Path

import yaml

from ..domain.entities.skill import Skill, SkillContract

logger = logging.getLogger(__name__)

class SkillRegistry:
    def __init__(self, skills_root: str | Path):
        self.skills_root = Path(skills_root)
        self.skills: dict[str, Skill] = {}
        self._load_skills()

    def _load_skills(self):
        """掃描目錄並載入所有 Skills"""
        if not self.skills_root.exists():
            logger.warning(f"Skills root directory not found: {self.skills_root}")
            return

        for skill_dir in self.skills_root.iterdir():
            if skill_dir.is_dir():
                skill_md = skill_dir / "SKILL.md"
                if skill_md.exists():
                    skill_id = skill_dir.name
                    contract_path = skill_dir / "contract.yaml"

                    skill = Skill(
                        id=skill_id,
                        path=skill_dir,
                        skill_md_path=skill_md,
                        contract_path=contract_path if contract_path.exists() else None
                    )

                    if skill.contract_path:
                        skill.contract = self._parse_contract(skill.contract_path)

                    self.skills[skill_id] = skill

        logger.info(f"Loaded {len(self.skills)} skills from {self.skills_root}")

    def _parse_contract(self, path: Path) -> SkillContract | None:
        """解析 contract.yaml"""
        try:
            with open(path, encoding="utf-8") as f:
                data = yaml.safe_load(f)
                if not data:
                    return None

                return SkillContract(
                    id=data.get("id", ""),
                    version=data.get("version", "1.0"),
                    semantic_tags=data.get("semantic_tags", {}),
                    triggers=data.get("triggers", {}),
                    inputs=data.get("contract", {}).get("inputs", []),
                    outputs=data.get("contract", {}).get("outputs", []),
                    completion_conditions=data.get("completion_conditions", {}),
                    tools=data.get("tools", {})
                )
        except Exception as e:
            logger.error(f"Error parsing contract at {path}: {e}")
            return None

    def get_skill(self, skill_id: str) -> Skill | None:
        return self.skills.get(skill_id)

    def list_skills(self) -> list[Skill]:
        return list(self.skills.values())

    def find_by_tag(self, tag: str, category: str = "domain") -> list[Skill]:
        """透過標籤搜尋 Skills"""
        results = []
        for skill in self.skills.values():
            if skill.contract and category in skill.contract.semantic_tags:
                if tag in skill.contract.semantic_tags[category]:
                    results.append(skill)
        return results

    def find_by_capability(self, capability: str) -> list[Skill]:
        """透過能力標籤搜尋 Skills"""
        results = []
        for skill in self.skills.values():
            if skill.contract and "capabilities" in skill.contract.semantic_tags:
                if capability in skill.contract.semantic_tags["capabilities"]:
                    results.append(skill)
        return results
