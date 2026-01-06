import logging
from pathlib import Path

from jinja2 import Environment, FileSystemLoader

from ..domain.entities.graph import CapabilityGraph
from ..registry.skill_registry import SkillRegistry
from ..runtime.state_manager import StateManager

logger = logging.getLogger(__name__)

class PromptCompiler:
    def __init__(self, skill_registry: SkillRegistry, template_dir: str | Path | None = None):
        self.skill_registry = skill_registry
        if template_dir is None:
            template_dir = Path(__file__).parent / "templates"
        self.env = Environment(loader=FileSystemLoader(str(template_dir)))

    def compile(self, graph: CapabilityGraph, state_manager: StateManager) -> str:
        """編譯 AGENTS.md 內容"""
        current_node_id = state_manager.current_node_id
        node = graph.get_node(current_node_id)

        if not node:
            logger.error(f"Node {current_node_id} not found in graph {graph.id}")
            return f"Error: Node {current_node_id} not found."

        # 準備模板數據
        template_data = {
            "capability_name": graph.name,
            "capability_id": graph.id,
            "current_node_id": current_node_id,
            "status": state_manager.state["status"],
            "description": graph.description or "無描述",
            "execution_id": state_manager.state["execution_id"],
            "variables": state_manager.state["variables"],
            "skill_content": "",
            "instructions": ""
        }

        # 處理 Skill 內容注入
        if node.skill_id:
            skill = self.skill_registry.get_skill(node.skill_id)
            if skill:
                template_data["skill_content"] = skill.get_content()
                template_data["instructions"] = f"請依照 [{skill.id}] 的說明執行任務。"
            else:
                template_data["instructions"] = f"錯誤:找不到 Skill [{node.skill_id}]"

        # 處理控制節點指令
        elif node.type.is_control():
            if node.type.value == "control.start":
                template_data["instructions"] = "任務開始,請準備進入下一個步驟。"
            elif node.type.value == "control.end":
                template_data["instructions"] = "任務已完成。"
            else:
                template_data["instructions"] = f"正在處理控制節點: {node.type.value}"

        # 處理互動節點
        elif node.type.is_interaction():
            template_data["instructions"] = f"等待用戶輸入: {node.prompt or '請確認'}"

        # 渲染模板
        template = self.env.get_template("agents_md.j2")
        return template.render(template_data)

    def write_to_file(self, content: str, output_path: str | Path) -> None:
        """寫入 AGENTS.md"""
        output_path = Path(output_path)
        try:
            output_path.write_text(content, encoding="utf-8")
            logger.info(f"Successfully wrote AGENTS.md to {output_path}")
        except Exception as e:
            logger.error(f"Error writing AGENTS.md: {e}")
