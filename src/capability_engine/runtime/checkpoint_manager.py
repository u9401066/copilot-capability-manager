import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

class CheckpointManager:
    def __init__(self, checkpoint_dir: str | Path):
        self.checkpoint_dir = Path(checkpoint_dir)
        self.checkpoint_dir.mkdir(parents=True, exist_ok=True)

    def create_checkpoint(self, capability_id: str, execution_id: str, total_steps: int) -> Path:
        """建立新的 Checkpoint"""
        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        filename = f"{capability_id}-{timestamp}.json"
        path = self.checkpoint_dir / filename

        checkpoint_data = {
            "capability": capability_id,
            "execution_id": execution_id,
            "status": "in-progress",
            "progress": { "total": total_steps, "completed": 0 },
            "currentItem": "start",
            "completedItems": [],
            "errors": []
        }

        self._save(path, checkpoint_data)
        return path

    def update_checkpoint(self, path: Path, current_item: str, completed_items: list[str], errors: list[str] | None = None):
        """更新 Checkpoint"""
        if not path.exists():
            return

        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            data["currentItem"] = current_item
            data["completedItems"] = completed_items
            data["progress"]["completed"] = len(completed_items)
            if errors:
                data["errors"].extend(errors)

            if data["progress"]["completed"] >= data["progress"]["total"]:
                data["status"] = "completed"

            self._save(path, data)
        except Exception as e:
            logger.error(f"Error updating checkpoint: {e}")

    def _save(self, path: Path, data: dict[str, Any]):
        try:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        except Exception as e:
            logger.error(f"Error saving checkpoint: {e}")
