import logging

from ..domain.entities.node import GraphNode
from ..domain.entities.skill import Skill
from ..registry.skill_registry import SkillRegistry

logger = logging.getLogger(__name__)

class AbstractNodeResolver:
    def __init__(self, skill_registry: SkillRegistry):
        self.skill_registry = skill_registry

    def resolve(self, node: GraphNode) -> Skill | None:
        """解析抽象節點，找到最適合的 Skill"""
        if not node.is_abstract() or not node.contract:
            return None

        contract = node.contract
        candidates = self.skill_registry.list_skills()

        # 1. 透過能力標籤 (Capabilities) 過濾
        if contract.capabilities:
            candidates = [
                s for s in candidates
                if s.contract and any(cap in s.contract.semantic_tags.get("capabilities", []) for cap in contract.capabilities)
            ]
            logger.debug(f"After capability filtering: {[s.id for s in candidates]}")

        # 2. 透過輸入/輸出契約過濾 (簡化版：檢查名稱是否存在)
        # 在 MVP 階段，我們主要依賴標籤，契約作為輔助驗證

        if not candidates:
            logger.warning(f"No skills found for abstract node {node.id}")
            return None

        # 3. 優先級排序 (MVP 簡化：返回第一個)
        # 未來可以根據 RCR 或用戶偏好排序
        selected = candidates[0]
        logger.info(f"Resolved abstract node {node.id} to skill {selected.id}")
        return selected
