import pytest
from src.capability_engine.domain.entities import CapabilityGraph, GraphNode, GraphEdge
from src.capability_engine.domain.value_objects import NodeType, EdgeType, NodeContract
from src.capability_engine.application import GraphValidatorService
from src.capability_engine.runtime.abstract_resolver import AbstractNodeResolver
from src.capability_engine.registry.skill_registry import SkillRegistry

def test_domain_entities():
    """測試領域實體"""
    graph = CapabilityGraph(id="test", name="Test Graph")
    start = GraphNode(id="start", type=NodeType.START)
    end = GraphNode(id="end", type=NodeType.END)
    
    graph.add_node(start)
    graph.add_node(end)
    graph.add_edge(GraphEdge(source="start", target="end"))
    
    assert graph.node_count == 2
    assert graph.edge_count == 1

def test_graph_validator():
    """測試圖驗證服務"""
    validator = GraphValidatorService()
    
    # 有效的圖
    graph = CapabilityGraph(id="valid", name="Valid Graph")
    graph.add_node(GraphNode(id="start", type=NodeType.START))
    graph.add_node(GraphNode(id="end", type=NodeType.END))
    graph.add_edge(GraphEdge(source="start", target="end"))
    
    result = validator.validate(graph)
    assert result["valid"] is True
    
    # 無效的圖 (孤立節點)
    invalid_graph = CapabilityGraph(id="invalid", name="Invalid Graph")
    invalid_graph.add_node(GraphNode(id="start", type=NodeType.START))
    invalid_graph.add_node(GraphNode(id="orphan", type=NodeType.SKILL))
    invalid_graph.add_node(GraphNode(id="end", type=NodeType.END))
    invalid_graph.add_edge(GraphEdge(source="start", target="end"))
    
    result = validator.validate(invalid_graph)
    assert result["valid"] is False
    assert any("orphan" in err.lower() for err in result["errors"])

def test_abstract_resolver():
    """測試抽象解析器"""
    # 這裡我們需要一個 Mock 或真實的 SkillRegistry
    # 由於 SkillRegistry 需要實體檔案，我們這裡簡單測試初始化
    registry = SkillRegistry(skills_root=".claude/skills")
    resolver = AbstractNodeResolver(registry)
    assert resolver is not None
