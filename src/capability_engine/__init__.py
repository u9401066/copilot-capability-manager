"""
Capability Engine - DDD Architecture
能力引擎 - 領域驅動設計架構
"""

# Domain Layer
# Application Layer
from .application import (
    ExecuteCapabilityUseCase,
    GraphValidatorService,
)
from .domain.entities import (
    CapabilityGraph,
    GraphEdge,
    GraphNode,
)
from .domain.value_objects import (
    BranchCondition,
    ComplexityLevel,
    ComplexityMetrics,
    EdgeType,
    ExecutionStatus,
    Implementation,
    NodeContract,
    NodeType,
)

__all__ = [
    "BranchCondition",
    "CapabilityGraph",
    "ComplexityLevel",
    "ComplexityMetrics",
    "EdgeType",
    # Application - Use Cases
    "ExecuteCapabilityUseCase",
    "ExecutionStatus",
    "GraphEdge",
    # Domain - Entities
    "GraphNode",
    # Application - Services
    "GraphValidatorService",
    "Implementation",
    "NodeContract",
    # Domain - Value Objects
    "NodeType",
]

__version__ = "1.0.0"
