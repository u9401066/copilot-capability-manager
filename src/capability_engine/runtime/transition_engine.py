import logging

from ..domain.entities.graph import CapabilityGraph
from ..domain.entities.node import GraphNode
from ..domain.value_objects import EdgeType, NodeType
from .state_manager import StateManager

logger = logging.getLogger(__name__)

class TransitionEngine:
    def __init__(self, state_manager: StateManager):
        self.state_manager = state_manager

    def get_next_node(self, graph: CapabilityGraph) -> str | None:
        """根據當前狀態決定下一個節點"""
        current_node_id = self.state_manager.current_node_id
        node = graph.get_node(current_node_id)

        if not node:
            return None

        # 1. 處理分支節點 (BRANCH)
        if node.type == NodeType.BRANCH:
            return self._evaluate_branch(node)

        # 2. 處理迴圈結束節點 (LOOP_END)
        if node.type == NodeType.LOOP_END:
            # 這裡需要邏輯判斷是回到 LOOP_START 還是繼續往下
            # 簡化版:檢查變數或次數
            pass

        # 3. 處理一般順序邊 (SEQUENCE)
        edges = graph.get_edges_from(current_node_id)
        if not edges:
            return None

        # 如果只有一條邊,直接走
        if len(edges) == 1:
            return edges[0].target

        # 如果有多條邊,尋找符合條件的
        for edge in edges:
            if edge.type == EdgeType.CONDITIONAL and edge.label:
                if self._evaluate_expression(edge.label):
                    return edge.target
            elif edge.type == EdgeType.SEQUENCE:
                # 預設順序邊作為 fallback
                return edge.target

        return None

    def _evaluate_branch(self, node: GraphNode) -> str | None:
        """評估分支節點的條件"""
        for condition in node.conditions:
            if self._evaluate_expression(condition.expression):
                return condition.target
        return None

    def _evaluate_expression(self, expression: str) -> bool:
        """評估簡單表達式"""
        if not expression:
            return True

        # 建立安全的評估環境
        safe_vars = self.state_manager.state["variables"].copy()

        try:
            # 這裡使用 eval 是為了 MVP 快速實作,生產環境應使用更安全的解析器
            # 限制 eval 的 globals 和 locals
            return eval(expression, {"__builtins__": {}}, safe_vars)
        except Exception as e:
            logger.error(f"Error evaluating expression '{expression}': {e}")
            return False

    def transition_to_next(self, graph: CapabilityGraph) -> bool:
        """執行跳轉"""
        next_node_id = self.get_next_node(graph)
        if next_node_id:
            logger.info(f"Transitioning from {self.state_manager.current_node_id} to {next_node_id}")
            self.state_manager.update_node(next_node_id)
            return True
        return False
