/**
 * Capability Engine Bridge - TypeScript 橋接層
 * 
 * 架構：
 * - Python 核心：圖執行、抽象節點解析、Fallback 處理
 * - TypeScript 橋接：VS Code Extension UI 呼叫 Python 引擎
 * 
 * 通訊方式：
 * 1. 直接 spawn Python process
 * 2. 透過 MCP Server（未來）
 */

import * as vscode from 'vscode';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';

// ═══════════════════════════════════════════════════════════════════
// 類型定義（與 Python 對應）
// ═══════════════════════════════════════════════════════════════════

export type NodeType = 
  | 'skill'
  | 'abstract'
  | 'control.start'
  | 'control.end'
  | 'control.branch'
  | 'control.merge'
  | 'control.loop_start'
  | 'control.loop_end'
  | 'interaction.confirm'
  | 'interaction.select'
  | 'interaction.input';

export type EdgeType = 'sequence' | 'conditional' | 'iteration' | 'parallel' | 'fallback';

export type ExecutionStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'waiting';

export type ComplexityLevel = 'trivial' | 'simple' | 'moderate' | 'complex' | 'very_complex';

export interface GraphNode {
  id: string;
  type: NodeType;
  skill_id?: string;
  contract?: {
    inputs: string[];
    outputs: string[];
    capabilities: string[];
  };
  implementations?: Array<{
    id: string;
    skill_id: string;
    priority: number;
    conditions: string[];
    fallbacks: string[];
  }>;
  conditions?: Array<{
    name: string;
    expression: string;
    target: string;
  }>;
  prompt?: string;
  options?: string[];
  outputs?: string[];
  max_iterations?: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  type: EdgeType;
  condition?: string;
  trigger?: string;
}

export interface CapabilityGraph {
  id: string;
  version: string;
  name: string;
  description: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  fallback_strategy?: string;
  max_retries?: number;
}

export interface GraphMetrics {
  node_count: number;
  edge_count: number;
  cyclomatic_complexity: number;
  max_depth: number;
  branch_factor: number;
  max_iterations: number;
  interaction_count: number;
  parallel_branches: number;
  abstract_nodes: number;
  complexity_score: number;
  complexity_level: ComplexityLevel;
}

export interface ExecutionStep {
  node_id: string;
  node_type: NodeType;
  skill_id?: string;
  status: ExecutionStatus;
  started_at: string;
  finished_at?: string;
  result?: any;
  error?: {
    type: string;
    message: string;
  };
  fallback_used: boolean;
  retry_count: number;
}

export interface ExecutionTrace {
  graph_id: string;
  started_at: string;
  finished_at?: string;
  status: ExecutionStatus;
  steps: ExecutionStep[];
  path: string[];
  variables: Record<string, any>;
  total_nodes: number;
  executed_nodes: number;
  failed_nodes: number;
  skipped_nodes: number;
  total_retries: number;
}

// ═══════════════════════════════════════════════════════════════════
// Python 引擎橋接
// ═══════════════════════════════════════════════════════════════════

export interface EngineCommand {
  command: 'execute' | 'validate' | 'metrics' | 'mermaid' | 'stop';
  graph?: CapabilityGraph;
  variables?: Record<string, any>;
}

export interface EngineResponse {
  success: boolean;
  data?: any;
  error?: string;
  status?: string;
  execution_id?: string;
}

export class CapabilityEngineBridge {
  private pythonPath: string;
  private enginePath: string;
  private process: ChildProcess | null = null;
  private outputChannel: vscode.OutputChannel;

  constructor(outputChannel: vscode.OutputChannel, workspaceRoot: string) {
    this.pythonPath = 'uv run python'; // 使用 uv 執行
    this.enginePath = path.join(workspaceRoot, 'src', 'capability_engine');
    this.outputChannel = outputChannel;
  }

  /**
   * 驗證圖結構
   */
  async validateGraph(graph: CapabilityGraph): Promise<{ valid: boolean; errors: string[] }> {
    const result = await this.runCliCommand('validate', [
      '--graph_json', JSON.stringify(graph)
    ]);

    if (result.success) {
      return result.data;
    } else {
      return { valid: false, errors: [result.error || 'Unknown error'] };
    }
  }

  /**
   * 計算複雜度指標
   */
  async calculateMetrics(graph: CapabilityGraph): Promise<GraphMetrics | null> {
    const result = await this.runCliCommand('metrics', [
      '--graph_json', JSON.stringify(graph)
    ]);

    return result.success ? result.data : null;
  }

  /**
   * 轉換為 Mermaid 格式
   */
  async toMermaid(capabilityId: string): Promise<string> {
    const result = await this.runCliCommand('mermaid', [
      '--capability_id', capabilityId
    ]);

    return result.success ? result.data : '';
  }

  /**
   * 停止執行
   */
  stop(): void {
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }

  /**
   * 開始執行能力
   */
  async startCapability(
    capabilityId: string,
    executionId: string,
    inputs: Record<string, any> = {}
  ): Promise<EngineResponse> {
    return this.runCliCommand('start', [
      capabilityId,
      executionId,
      '--inputs', JSON.stringify(inputs)
    ]);
  }

  /**
   * 完成當前步驟
   */
  async completeStep(
    executionId: string,
    outputs: Record<string, any> = {}
  ): Promise<EngineResponse> {
    return this.runCliCommand('complete', [
      executionId,
      '--outputs', JSON.stringify(outputs)
    ]);
  }

  /**
   * 取得執行狀態
   */
  async getStatus(executionId: string): Promise<EngineResponse> {
    return this.runCliCommand('status', [executionId]);
  }

  /**
   * 執行底層 CLI 命令
   */
  private async runCliCommand(command: string, args: string[]): Promise<EngineResponse> {
    return new Promise((resolve) => {
      const fullArgs = ['run', 'python', this.enginePath, command, ...args];
      
      const process = spawn(this.pythonPath, fullArgs, {
        cwd: path.dirname(path.dirname(path.dirname(this.enginePath)))
      });

      let stdout = '';
      let stderr = '';

      process.stdout.on('data', (data: any) => stdout += data.toString());
      process.stderr.on('data', (data: any) => stderr += data.toString());

      process.on('close', (code: any) => {
        if (code === 0 && stdout) {
          try {
            resolve(JSON.parse(stdout.trim()));
          } catch (e) {
            resolve({ success: false, error: `Parse error: ${stdout}` });
          }
        } else {
          resolve({ success: false, error: stderr || `Exit code ${code}` });
        }
      });
    });
  }

  /**
   * 設定互動處理器
   */
  private setupInteractionHandler(
    handler: (type: string, prompt: string, options?: string[]) => Promise<any>
  ): void {
    // TODO: 實作透過 IPC 與 Python process 通訊的互動處理
    // 目前先用同步執行，未來可改為 MCP Server
  }

  dispose(): void {
    this.stop();
    this.outputChannel.dispose();
  }
}

// ═══════════════════════════════════════════════════════════════════
// VS Code 整合
// ═══════════════════════════════════════════════════════════════════

/**
 * 在 VS Code 中顯示圖的預覽
 */
export async function showGraphPreview(
  bridge: CapabilityEngineBridge,
  graph: CapabilityGraph
): Promise<void> {
  const mermaid = await bridge.toMermaid(graph.id);
  const metrics = await bridge.calculateMetrics(graph);

  const panel = vscode.window.createWebviewPanel(
    'capabilityGraphPreview',
    `Graph: ${graph.name || graph.id}`,
    vscode.ViewColumn.Beside,
    { enableScripts: true }
  );

  panel.webview.html = `
<!DOCTYPE html>
<html>
<head>
  <script src="https://cdn.jsdelivr.net/npm/mermaid/dist/mermaid.min.js"></script>
  <style>
    body { font-family: var(--vscode-font-family); padding: 20px; }
    .metrics { margin-bottom: 20px; padding: 10px; background: var(--vscode-editor-background); border-radius: 4px; }
    .metrics h3 { margin-top: 0; }
    .metrics-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .metric { text-align: center; }
    .metric-value { font-size: 24px; font-weight: bold; color: var(--vscode-textLink-foreground); }
    .metric-label { font-size: 12px; color: var(--vscode-descriptionForeground); }
    .complexity-${metrics?.complexity_level} { color: ${getComplexityColor(metrics?.complexity_level)}; }
    .mermaid { margin-top: 20px; }
  </style>
</head>
<body>
  <div class="metrics">
    <h3>📊 複雜度指標</h3>
    <div class="metrics-grid">
      <div class="metric">
        <div class="metric-value">${metrics?.node_count ?? '-'}</div>
        <div class="metric-label">節點數</div>
      </div>
      <div class="metric">
        <div class="metric-value">${metrics?.cyclomatic_complexity ?? '-'}</div>
        <div class="metric-label">環路複雜度</div>
      </div>
      <div class="metric">
        <div class="metric-value">${metrics?.abstract_nodes ?? '-'}</div>
        <div class="metric-label">抽象節點</div>
      </div>
      <div class="metric">
        <div class="metric-value">${metrics?.max_depth ?? '-'}</div>
        <div class="metric-label">最大深度</div>
      </div>
      <div class="metric">
        <div class="metric-value complexity-${metrics?.complexity_level}">${metrics?.complexity_score?.toFixed(0) ?? '-'}</div>
        <div class="metric-label">複雜度分數</div>
      </div>
      <div class="metric">
        <div class="metric-value complexity-${metrics?.complexity_level}">${metrics?.complexity_level ?? '-'}</div>
        <div class="metric-label">等級</div>
      </div>
    </div>
  </div>
  
  <h3>🔗 圖結構</h3>
  <div class="mermaid">
${mermaid}
  </div>
  
  <script>
    mermaid.initialize({ startOnLoad: true, theme: 'dark' });
  </script>
</body>
</html>
`;
}

function getComplexityColor(level?: string): string {
  switch (level) {
    case 'trivial': return '#4CAF50';
    case 'simple': return '#8BC34A';
    case 'moderate': return '#FFC107';
    case 'complex': return '#FF9800';
    case 'very_complex': return '#F44336';
    default: return 'inherit';
  }
}

/**
 * 執行能力圖並顯示進度
 */
export async function executeWithProgress(
  bridge: CapabilityEngineBridge,
  capabilityId: string,
  variables?: Record<string, any>
): Promise<void> {
  return vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `執行: ${capabilityId}`,
      cancellable: true,
    },
    async (progress: vscode.Progress<{ message?: string; increment?: number }>, token: vscode.CancellationToken) => {
      const executionId = `exec-${Date.now()}`;
      
      progress.report({ message: '正在啟動...' });
      const startResult = await bridge.startCapability(capabilityId, executionId, variables);
      
      if (!startResult.success) {
        vscode.window.showErrorMessage(`啟動失敗: ${startResult.error}`);
        return;
      }

      vscode.window.showInformationMessage(`🚀 Capability "${capabilityId}" 已啟動！請查看 AGENTS.md 並與 Copilot 互動。`);
      
      // 在新架構下，我們不自動執行所有步驟，而是讓用戶手動點擊 "Complete Step"
      // 或者我們可以提供一個自動模式，但這需要 Copilot 的反饋
    }
  );
}
