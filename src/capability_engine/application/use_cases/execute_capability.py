"""
Application - Use Cases - Execute Capability
應用層 - 用例 - 執行能力 (Orchestrator)
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ...domain.value_objects import ExecutionStatus, NodeType

if TYPE_CHECKING:
    from ...compiler.prompt_compiler import PromptCompiler
    from ...registry.capability_registry import CapabilityRegistry
    from ...registry.skill_registry import SkillRegistry
    from ...runtime.abstract_resolver import AbstractNodeResolver
    from ...runtime.checkpoint_manager import CheckpointManager
    from ...runtime.state_manager import StateManager
    from ...runtime.transition_engine import TransitionEngine

logger = logging.getLogger(__name__)

class ExecuteCapabilityUseCase:
    """
    執行能力用例 (Orchestrator)

    負責協調各個組件:
    1. 從 StateManager 獲取當前狀態
    2. 使用 AbstractNodeResolver 解析抽象節點
    3. 使用 PromptCompiler 生成 AGENTS.md
    4. 使用 TransitionEngine 決定下一個節點
    5. 使用 CheckpointManager 記錄進度
    """

    def __init__(
        self,
        skill_registry: SkillRegistry,
        capability_registry: CapabilityRegistry,
        state_manager: StateManager,
        transition_engine: TransitionEngine,
        abstract_resolver: AbstractNodeResolver,
        prompt_compiler: PromptCompiler,
        checkpoint_manager: CheckpointManager | None = None,
        agents_md_path: str = "AGENTS.md"
    ):
        self.skill_registry = skill_registry
        self.capability_registry = capability_registry
        self.state_manager = state_manager
        self.transition_engine = transition_engine
        self.abstract_resolver = abstract_resolver
        self.prompt_compiler = prompt_compiler
        self.checkpoint_manager = checkpoint_manager
        self.agents_md_path = agents_md_path

    def start_capability(self, capability_id: str, execution_id: str, inputs: dict[str, Any]) -> None:
        """
        啟動一個新的能力執行實例
        """
        # 1. 獲取能力圖
        graph = self.capability_registry.get_capability(capability_id)
        if not graph:
            raise ValueError(f"Capability {capability_id} not found")

        # 2. 找到起始節點
        start_nodes = graph.find_start_nodes()
        if not start_nodes:
            raise ValueError(f"No start node found in capability {capability_id}")

        start_node = start_nodes[0]

        # 3. 初始化狀態
        self.state_manager.state["execution_id"] = execution_id
        self.state_manager.state["capability_id"] = capability_id
        self.state_manager.state["current_node_id"] = start_node.id
        self.state_manager.state["variables"] = inputs
        self.state_manager.state["status"] = ExecutionStatus.RUNNING.value
        self.state_manager.state["history"] = []

        # 4. 建立 Checkpoint
        if self.checkpoint_manager:
            checkpoint_path = self.checkpoint_manager.create_checkpoint(
                capability_id,
                execution_id,
                graph.node_count
            )
            self.state_manager.state["checkpoint_path"] = str(checkpoint_path)

        self.state_manager.save()

        # 5. 執行第一步
        self.run_step()

    def run_step(self) -> str:
        """
        執行當前步驟:編譯 Prompt 並更新 AGENTS.md
        """
        # 1. 獲取能力圖
        capability_id = self.state_manager.state["capability_id"]
        graph = self.capability_registry.get_capability(capability_id)
        if not graph:
            return "Error: Capability not found"

        # 2. 獲取當前節點
        current_node_id = self.state_manager.current_node_id
        node = graph.get_node(current_node_id)
        if not node:
            return f"Error: Node {current_node_id} not found"

        # 3. 如果是抽象節點,進行解析
        if node.type == NodeType.ABSTRACT:
            resolved_skill = self.abstract_resolver.resolve(node)
            if resolved_skill:
                # 動態將解析後的 skill_id 注入節點 (僅限本次執行)
                node.skill_id = resolved_skill.id

        # 4. 編譯 Prompt
        prompt = self.prompt_compiler.compile(graph, self.state_manager)

        # 5. 寫入 AGENTS.md (JIT 注入)
        self.prompt_compiler.write_to_file(prompt, self.agents_md_path)

        # 6. 更新 Checkpoint
        self._update_checkpoint()

        return prompt

    def complete_step(self, outputs: dict[str, Any]) -> bool:
        """
        完成當前步驟,並跳轉到下一個節點
        """
        # 1. 更新變數 (Outputs)
        for k, v in outputs.items():
            self.state_manager.set_variable(k, v)

        # 2. 獲取能力圖
        capability_id = self.state_manager.state["capability_id"]
        graph = self.capability_registry.get_capability(capability_id)
        if not graph:
            return False

        # 3. 執行跳轉
        success = self.transition_engine.transition_to_next(graph)

        if not success:
            # 沒有下一個節點,標記為完成
            self.state_manager.state["status"] = ExecutionStatus.COMPLETED.value
            # 將最後一個節點也加入歷史紀錄
            if self.state_manager.current_node_id not in self.state_manager.state["history"]:
                self.state_manager.state["history"].append(self.state_manager.current_node_id)
            self.state_manager.save()

            # 更新最後一次 Checkpoint
            self._update_checkpoint()

            # 寫入完成訊息到 AGENTS.md
            self.prompt_compiler.write_to_file("# 任務完成\n\n所有步驟已執行完畢。", self.agents_md_path)
            return False

        # 4. 執行下一步
        self.run_step()
        return True

    def _update_checkpoint(self) -> None:
        """更新 Checkpoint 檔案"""
        if not self.checkpoint_manager or "checkpoint_path" not in self.state_manager.state:
            return

        checkpoint_path = Path(self.state_manager.state["checkpoint_path"])
        self.checkpoint_manager.update_checkpoint(
            checkpoint_path,
            current_item=self.state_manager.current_node_id,
            completed_items=self.state_manager.state.get("history", [])
        )
