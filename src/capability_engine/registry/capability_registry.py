import logging
from pathlib import Path

import yaml

from ..domain.entities.edge import GraphEdge
from ..domain.entities.graph import CapabilityGraph
from ..domain.entities.node import GraphNode
from ..domain.value_objects import BranchCondition, EdgeType, NodeContract, NodeType

logger = logging.getLogger(__name__)

class CapabilityRegistry:
    def __init__(self, capabilities_root: str | Path):
        self.capabilities_root = Path(capabilities_root)
        self.capabilities: dict[str, CapabilityGraph] = {}
        self._load_capabilities()

    def _load_capabilities(self):
        """掃描目錄並載入所有 Capabilities"""
        if not self.capabilities_root.exists():
            logger.warning(f"Capabilities root directory not found: {self.capabilities_root}")
            return

        for cap_dir in self.capabilities_root.iterdir():
            if cap_dir.is_dir():
                graph_yaml = cap_dir / "graph.yaml"
                if graph_yaml.exists():
                    try:
                        graph = self._load_graph(graph_yaml)
                        if graph:
                            self.capabilities[graph.id] = graph
                    except Exception as e:
                        logger.error(f"Error loading capability at {cap_dir}: {e}")

        logger.info(f"Loaded {len(self.capabilities)} capabilities from {self.capabilities_root}")

    def _load_graph(self, path: Path) -> CapabilityGraph | None:
        """從 YAML 載入能力圖"""
        with open(path, encoding="utf-8") as f:
            data = yaml.safe_load(f)
            if not data:
                return None

            graph = CapabilityGraph(
                id=data.get("id", ""),
                name=data.get("name", ""),
                description=data.get("description", ""),
                version=data.get("version", "1.0.0")
            )

            # 載入節點
            for node_data in data.get("nodes", []):
                node_type_str = node_data.get("type", "skill")
                try:
                    node_type = NodeType(node_type_str)
                except ValueError:
                    # 處理一些縮寫或變體
                    if node_type_str == "start":
                        node_type = NodeType.START
                    elif node_type_str == "end":
                        node_type = NodeType.END
                    elif node_type_str == "branch":
                        node_type = NodeType.BRANCH
                    else:
                        node_type = NodeType.SKILL

                node = GraphNode(
                    id=node_data.get("id", ""),
                    type=node_type,
                    skill_id=node_data.get("skill_id"),
                    prompt=node_data.get("prompt"),
                    max_iterations=node_data.get("max_iterations", 10)
                )

                # 處理抽象節點契約
                if "requirement" in node_data:
                    req = node_data["requirement"]
                    node.contract = NodeContract(
                        inputs=tuple(req.get("inputs", [])),
                        outputs=tuple(req.get("outputs", [])),
                        capabilities=tuple(req.get("capabilities", []))
                    )

                # 處理分支條件
                if "conditions" in node_data:
                    for cond_data in node_data["conditions"]:
                        node.conditions.append(BranchCondition(
                            name=cond_data.get("name", ""),
                            expression=cond_data.get("expression", ""),
                            target=cond_data.get("target", "")
                        ))

                graph.add_node(node)

            # 載入邊
            for edge_data in data.get("edges", []):
                edge_type_str = edge_data.get("type", "sequence")
                try:
                    edge_type = EdgeType(edge_type_str)
                except ValueError:
                    edge_type = EdgeType.SEQUENCE

                edge = GraphEdge(
                    source=edge_data.get("from", ""),
                    target=edge_data.get("to", ""),
                    type=edge_type,
                    label=edge_data.get("condition")
                )
                graph.add_edge(edge)

            return graph

    def get_capability(self, capability_id: str) -> CapabilityGraph | None:
        return self.capabilities.get(capability_id)

    def list_capabilities(self) -> list[CapabilityGraph]:
        return list(self.capabilities.values())
