import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

class StateManager:
    def __init__(self, state_path: str | Path):
        self.state_path = Path(state_path)
        self.state: dict[str, Any] = {
            "execution_id": "",
            "capability_id": "",
            "current_node_id": "start",
            "status": "pending",
            "variables": {},
            "history": [],
            "started_at": "",
            "updated_at": ""
        }

    def load(self) -> bool:
        """載入狀態"""
        if self.state_path.exists():
            try:
                with open(self.state_path, encoding="utf-8") as f:
                    self.state = json.load(f)
                return True
            except Exception as e:
                logger.error(f"Error loading state: {e}")
        return False

    def save(self):
        """儲存狀態"""
        self.state["updated_at"] = datetime.now().isoformat()
        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            with open(self.state_path, "w", encoding="utf-8") as f:
                json.dump(self.state, f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Error saving state: {e}")

    def update_node(self, node_id: str):
        """更新當前節點"""
        if self.state["current_node_id"] != node_id:
            self.state["history"].append(self.state["current_node_id"])
            self.state["current_node_id"] = node_id
            self.save()

    def set_variable(self, key: str, value: Any):
        """設定變數"""
        self.state["variables"][key] = value
        self.save()

    def get_variable(self, key: str, default: Any = None) -> Any:
        """取得變數"""
        return self.state["variables"].get(key, default)

    @property
    def current_node_id(self) -> str:
        return self.state["current_node_id"]
