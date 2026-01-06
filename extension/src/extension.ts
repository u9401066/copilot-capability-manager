/**
 * Copilot Capability Manager - VS Code Extension
 * 
 * 管理 Agent Skills 和 Capabilities 的視覺化工具
 */

import * as vscode from 'vscode';
import { SkillService, CapabilityService, CapabilityEngineBridge } from './services';
import { SkillTreeProvider, SkillManagerProvider, CapabilityBuilderProvider, CapabilityTreeProvider } from './providers';
import { registerCommands } from './commands';

export function activate(context: vscode.ExtensionContext): void {
    const outputChannel = vscode.window.createOutputChannel('CCM Engine');
    outputChannel.appendLine('[CCM] Extension activating...');
    console.log('Copilot Capability Manager is now active');

    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        vscode.window.showWarningMessage('請開啟一個工作區以使用 Copilot Capability Manager');
        return;
    }

    const workspaceRoot = workspaceFolder.uri.fsPath;
    outputChannel.appendLine(`[CCM] Workspace root: ${workspaceRoot}`);

    try {
        // 初始化服務
        outputChannel.appendLine('[CCM] Initializing services...');
        const bridge = new CapabilityEngineBridge(outputChannel, workspaceRoot);
        const skillService = new SkillService(workspaceRoot);
        const capabilityService = new CapabilityService(workspaceRoot, skillService);
        outputChannel.appendLine('[CCM] Services initialized');

    // 初始化 Providers
        outputChannel.appendLine('[CCM] Initializing providers...');
        const activeSkillTreeProvider = new SkillTreeProvider(skillService, 'active');
        const bankSkillTreeProvider = new SkillTreeProvider(skillService, 'bank');
        const capabilityTreeProvider = new CapabilityTreeProvider(capabilityService);
        const skillManagerProvider = new SkillManagerProvider(context.extensionUri, skillService);
        const capabilityBuilderProvider = new CapabilityBuilderProvider(
            context.extensionUri,
            capabilityService,
            skillService
        );
        outputChannel.appendLine('[CCM] Providers initialized');

    // 註冊 TreeViews
        outputChannel.appendLine('[CCM] Registering tree views...');
        context.subscriptions.push(
            vscode.window.registerTreeDataProvider('ccm.activeSkills', activeSkillTreeProvider)
        );
        
        context.subscriptions.push(
            vscode.window.registerTreeDataProvider('ccm.skillBank', bankSkillTreeProvider)
        );
        
        context.subscriptions.push(
            vscode.window.registerTreeDataProvider('ccm.capabilityExplorer', capabilityTreeProvider)
        );

    // 註冊 WebviewViewProviders
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            SkillManagerProvider.viewType,
            skillManagerProvider
        )
    );

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            CapabilityBuilderProvider.viewType,
            capabilityBuilderProvider
        )
    );

    // 註冊命令
    registerCommands(
        context,
        skillService,
        capabilityService,
        bridge,
        activeSkillTreeProvider,
        bankSkillTreeProvider,
        capabilityTreeProvider,
        skillManagerProvider,
        capabilityBuilderProvider
    );

    // 監視檔案變更，自動重新整理
    const config = vscode.workspace.getConfiguration('ccm');
    if (config.get<boolean>('autoRefresh', true)) {
        const skillsPath = config.get<string>('skillsPath', '.claude/skills');
        const bankPath = '.ccm/skill-bank';
        const promptsPath = config.get<string>('promptsPath', '.github/prompts');
        
        // Active Skills 監視
        const activeWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(workspaceFolder, `${skillsPath}/**/SKILL.md`)
        );
        activeWatcher.onDidCreate(() => activeSkillTreeProvider.refresh());
        activeWatcher.onDidDelete(() => activeSkillTreeProvider.refresh());
        activeWatcher.onDidChange(() => activeSkillTreeProvider.refresh());
        context.subscriptions.push(activeWatcher);

        // Bank Skills 監視
        const bankWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(workspaceFolder, `${bankPath}/**/SKILL.md`)
        );
        bankWatcher.onDidCreate(() => bankSkillTreeProvider.refresh());
        bankWatcher.onDidDelete(() => bankSkillTreeProvider.refresh());
        bankWatcher.onDidChange(() => bankSkillTreeProvider.refresh());
        context.subscriptions.push(bankWatcher);
        
        // Capabilities 監視
        const capWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(workspaceFolder, `${promptsPath}/cp.*.prompt.md`)
        );
        capWatcher.onDidCreate(() => capabilityTreeProvider.refresh());
        capWatcher.onDidDelete(() => capabilityTreeProvider.refresh());
        capWatcher.onDidChange(() => capabilityTreeProvider.refresh());
        context.subscriptions.push(capWatcher);
    }

    outputChannel.appendLine('[CCM] Extension activated successfully');
    vscode.window.showInformationMessage('Copilot Capability Manager 已啟動');
    
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        outputChannel.appendLine(`[CCM] ERROR: ${errorMessage}`);
        vscode.window.showErrorMessage(`CCM 啟動失敗: ${errorMessage}`);
        console.error('CCM activation error:', error);
    }
}

export function deactivate(): void {
    console.log('Copilot Capability Manager is now deactivated');
}
