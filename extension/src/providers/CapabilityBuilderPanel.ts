/**
 * CapabilityBuilderPanel - 獨立 Webview Panel 的 Capability 編輯器
 * 
 * 使用獨立面板而非側邊欄，提供更大的編輯空間
 */

import * as vscode from 'vscode';
import { CapabilityService } from '../services/CapabilityService';
import { SkillService } from '../services/SkillService';
import { ValidationService } from '../services/ValidationService';
import { Capability, CapabilityStep } from '../types/capability';
import { Skill } from '../types/skill';

export class CapabilityBuilderPanel {
    public static currentPanel: CapabilityBuilderPanel | undefined;
    public static readonly viewType = 'ccm.capabilityBuilderPanel';
    
    private readonly _panel: vscode.WebviewPanel;
    private readonly _extensionUri: vscode.Uri;
    private _disposables: vscode.Disposable[] = [];
    private currentCapability?: Capability;
    private availableSkills: Skill[] = [];
    private validationService: ValidationService;

    public static async createOrShow(
        extensionUri: vscode.Uri,
        capabilityService: CapabilityService,
        skillService: SkillService,
        capabilityId?: string
    ): Promise<void> {
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;

        // 如果已經有面板，顯示它
        if (CapabilityBuilderPanel.currentPanel) {
            CapabilityBuilderPanel.currentPanel._panel.reveal(column);
            if (capabilityId) {
                await CapabilityBuilderPanel.currentPanel.loadCapability(capabilityId, capabilityService);
            } else {
                CapabilityBuilderPanel.currentPanel.showNewCapabilityForm();
            }
            return;
        }

        // 否則建立新面板
        const panel = vscode.window.createWebviewPanel(
            CapabilityBuilderPanel.viewType,
            '🔧 Capability Builder',
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [extensionUri]
            }
        );

        CapabilityBuilderPanel.currentPanel = new CapabilityBuilderPanel(
            panel, extensionUri, capabilityService, skillService
        );

        // 初始化並載入資料
        await CapabilityBuilderPanel.currentPanel._initialize();

        if (capabilityId) {
            await CapabilityBuilderPanel.currentPanel.loadCapability(capabilityId, capabilityService);
        } else {
            CapabilityBuilderPanel.currentPanel.showNewCapabilityForm();
        }
    }

    private async _initialize(): Promise<void> {
        // 先載入 skills
        console.log('[CCM] Starting _initialize...');
        try {
            this.availableSkills = await this.skillService.listActiveSkills();
            console.log(`[CCM] Loaded ${this.availableSkills.length} active skills`);
            
            const bankSkills = await this.skillService.listBankSkills();
            console.log(`[CCM] Loaded ${bankSkills.length} bank skills`);
            
            const activeIds = new Set(this.availableSkills.map(s => s.id));
            for (const skill of bankSkills) {
                if (!activeIds.has(skill.id)) {
                    this.availableSkills.push(skill);
                }
            }
            console.log(`[CCM] Total ${this.availableSkills.length} skills available`);
        } catch (error) {
            console.error('[CCM] Error loading skills:', error);
            this.availableSkills = [];
        }
        
        // 設定 HTML 內容
        this._panel.webview.html = this._getHtmlContent();
        console.log('[CCM] HTML content set');
        
        // 等待一段時間確保 webview 準備好，然後發送 skills
        await new Promise(resolve => setTimeout(resolve, 300));
        console.log('[CCM] Sending initial skills');
        await this.sendSkillsToWebview();
    }

    private constructor(
        panel: vscode.WebviewPanel,
        extensionUri: vscode.Uri,
        private readonly capabilityService: CapabilityService,
        private readonly skillService: SkillService
    ) {
        this._panel = panel;
        this._extensionUri = extensionUri;
        this.validationService = new ValidationService(skillService);

        // 監聽面板關閉
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

        // 監聽來自 Webview 的訊息
        this._panel.webview.onDidReceiveMessage(
            async (message: any) => {
                console.log('[CCM] Webview message:', message.command);
                switch (message.command) {
                    case 'ready':
                        await this.sendSkillsToWebview();
                        break;
                    case 'saveCapability':
                        await this.saveCapability(message.capability);
                        break;
                    case 'createCapability':
                        await this.createCapability(message.capability);
                        break;
                    case 'requestSkills':
                        await this.sendSkillsToWebview();
                        break;
                    case 'openPromptFile':
                        if (this.currentCapability) {
                            vscode.commands.executeCommand('ccm.capability.openFile', this.currentCapability.id);
                        }
                        break;
                    case 'log':
                        console.log('[CCM Webview]', message.text);
                        break;
                }
            },
            null,
            this._disposables
        );
    }

    public async loadCapability(capabilityId: string, capabilityService: CapabilityService): Promise<void> {
        const capability = await capabilityService.getCapability(capabilityId);
        if (capability) {
            this.currentCapability = capability;
            this._panel.title = `🔧 ${capability.name || capability.id}`;
            await this.sendSkillsToWebview();
            this.sendCapabilityToWebview();
        }
    }

    public showNewCapabilityForm(): void {
        this.currentCapability = undefined;
        this._panel.title = '🔧 新增 Capability';
        this.sendSkillsToWebview();
        this._panel.webview.postMessage({
            command: 'showNewCapabilityForm'
        });
    }

    private sendCapabilityToWebview(): void {
        if (this.currentCapability) {
            this._panel.webview.postMessage({
                command: 'loadCapability',
                capability: this.currentCapability
            });
        }
    }

    private async sendSkillsToWebview(): Promise<void> {
        if (this.availableSkills.length === 0) {
            this.availableSkills = await this.skillService.listActiveSkills();
            const bankSkills = await this.skillService.listBankSkills();
            const activeIds = new Set(this.availableSkills.map(s => s.id));
            for (const skill of bankSkills) {
                if (!activeIds.has(skill.id)) {
                    this.availableSkills.push(skill);
                }
            }
        }
        console.log(`[CCM] Sending ${this.availableSkills.length} skills to webview`);
        this._panel.webview.postMessage({
            command: 'skillsList',
            skills: this.availableSkills.map(s => ({
                id: s.id,
                name: s.name || s.id,
                description: s.description?.split('\n')[0] || ''
            }))
        });
    }

    private async saveCapability(capability: Capability): Promise<void> {
        try {
            if (this.currentCapability) {
                await this.capabilityService.updateCapability(capability.id, capability);
                vscode.window.showInformationMessage(`✅ Capability "${capability.name}" 已儲存`);
            } else {
                await this.capabilityService.createCapability(capability);
                this.currentCapability = capability;
                vscode.window.showInformationMessage(`✅ Capability "${capability.name}" 已建立`);
            }
            vscode.commands.executeCommand('ccm.capability.refresh');
        } catch (error) {
            vscode.window.showErrorMessage(`儲存失敗: ${error}`);
        }
    }

    private async createCapability(capability: Capability): Promise<void> {
        try {
            await this.capabilityService.createCapability(capability);
            this.currentCapability = capability;
            this._panel.title = `🔧 ${capability.name || capability.id}`;
            vscode.window.showInformationMessage(`✅ Capability "${capability.name}" 已建立`);
            vscode.commands.executeCommand('ccm.capability.refresh');
        } catch (error) {
            vscode.window.showErrorMessage(`建立失敗: ${error}`);
        }
    }

    public dispose(): void {
        CapabilityBuilderPanel.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const d = this._disposables.pop();
            if (d) d.dispose();
        }
    }

    private _getHtmlContent(): string {
        const nonce = getNonce();

        return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Capability Builder</title>
    <style>
        * { box-sizing: border-box; }
        body {
            font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
            font-size: 13px;
            color: var(--vscode-foreground, #cccccc);
            background: var(--vscode-editor-background, #1e1e1e);
            padding: 20px;
            margin: 0;
        }
        
        .container { max-width: 900px; margin: 0 auto; }
        
        h1 { 
            font-size: 24px; 
            margin-bottom: 20px;
            color: var(--vscode-foreground);
        }
        
        .form-row { 
            display: grid; 
            grid-template-columns: 1fr 1fr; 
            gap: 20px; 
            margin-bottom: 20px;
        }
        
        .form-group { margin-bottom: 15px; }
        .form-group.full-width { grid-column: 1 / -1; }
        
        label {
            display: block;
            margin-bottom: 5px;
            font-weight: 600;
            color: var(--vscode-foreground);
        }
        
        input, select, textarea {
            width: 100%;
            padding: 8px 12px;
            border: 1px solid var(--vscode-input-border, #3c3c3c);
            background: var(--vscode-input-background, #3c3c3c);
            color: var(--vscode-input-foreground, #cccccc);
            border-radius: 4px;
            font-size: 13px;
        }
        
        input:focus, select:focus, textarea:focus {
            outline: none;
            border-color: var(--vscode-focusBorder, #007acc);
        }
        
        textarea { min-height: 80px; resize: vertical; }
        
        .hint {
            font-size: 11px;
            color: var(--vscode-descriptionForeground, #808080);
            margin-top: 4px;
        }
        
        /* Steps Section */
        .section-title {
            font-size: 16px;
            font-weight: 600;
            margin: 30px 0 15px;
            padding-bottom: 10px;
            border-bottom: 1px solid var(--vscode-panel-border, #3c3c3c);
        }
        
        .step-list { margin-bottom: 20px; }
        
        .step-item {
            background: var(--vscode-editor-inactiveSelectionBackground, #264f78);
            border: 1px solid var(--vscode-panel-border, #3c3c3c);
            border-radius: 6px;
            padding: 15px;
            margin-bottom: 10px;
            display: grid;
            grid-template-columns: auto 1fr auto auto;
            gap: 15px;
            align-items: center;
        }
        
        .step-number {
            width: 30px;
            height: 30px;
            background: var(--vscode-button-background, #0e639c);
            color: var(--vscode-button-foreground, white);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
        }
        
        .step-content { flex: 1; }
        .step-content select { margin-bottom: 8px; }
        
        .step-actions {
            display: flex;
            gap: 5px;
        }
        
        /* Buttons */
        button {
            padding: 8px 16px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 13px;
            transition: background 0.2s;
        }
        
        .btn-primary {
            background: var(--vscode-button-background, #0e639c);
            color: var(--vscode-button-foreground, white);
        }
        .btn-primary:hover { background: var(--vscode-button-hoverBackground, #1177bb); }
        
        .btn-secondary {
            background: var(--vscode-button-secondaryBackground, #3a3d41);
            color: var(--vscode-button-secondaryForeground, white);
        }
        .btn-secondary:hover { background: #4a4d51; }
        
        .btn-danger {
            background: var(--vscode-errorForeground, #f14c4c);
            color: white;
        }
        
        .btn-icon {
            width: 28px;
            height: 28px;
            padding: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: transparent;
            color: var(--vscode-foreground);
            border: 1px solid var(--vscode-panel-border, #3c3c3c);
        }
        .btn-icon:hover { background: var(--vscode-list-hoverBackground); }
        
        .add-step-btn {
            width: 100%;
            padding: 12px;
            border: 2px dashed var(--vscode-panel-border, #3c3c3c);
            background: transparent;
            color: var(--vscode-descriptionForeground);
            border-radius: 6px;
        }
        .add-step-btn:hover {
            border-color: var(--vscode-focusBorder);
            color: var(--vscode-foreground);
        }
        
        .button-group {
            display: flex;
            gap: 10px;
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid var(--vscode-panel-border);
        }
        
        .empty-state {
            text-align: center;
            padding: 60px 20px;
            color: var(--vscode-descriptionForeground);
        }
        .empty-state p { margin-bottom: 20px; }
        
        .loading { text-align: center; padding: 40px; }
        
        .status-badge {
            font-size: 12px;
            padding: 4px 8px;
            background: var(--vscode-badge-background);
            color: var(--vscode-badge-foreground);
            border-radius: 10px;
            margin-left: 10px;
        }
        
        .step-details {
            margin-top: 12px;
            padding-top: 12px;
            border-top: 1px solid var(--vscode-panel-border, #3c3c3c);
        }
        
        .step-details textarea {
            min-height: 60px;
            margin-bottom: 8px;
        }
        
        .skill-info {
            font-size: 11px;
            color: var(--vscode-descriptionForeground);
            margin-top: 4px;
            font-style: italic;
        }
    </style>
</head>
<body>
    <div class="container">
        <div id="loading" class="loading">
            <p>⏳ 載入 Skills...</p>
        </div>
        
        <div id="empty-state" class="empty-state" style="display: none;">
            <h1>🔧 Capability Builder</h1>
            <p>建立新的 Capability 來組合多個 Skills 成為自動化工作流程</p>
            <button class="btn-primary" id="btn-new">+ 新增 Capability</button>
        </div>
        
        <div id="capability-form" style="display: none;">
            <h1>
                <span id="form-title">新增 Capability</span>
                <span class="status-badge" id="skills-status">0 Skills</span>
            </h1>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="cap-id">ID *</label>
                    <input type="text" id="cap-id" placeholder="例如：write_report">
                    <div class="hint">將產生 /cp.{id} 指令供 Copilot 使用</div>
                </div>
                
                <div class="form-group">
                    <label for="cap-name">名稱 *</label>
                    <input type="text" id="cap-name" placeholder="例如：文獻評讀">
                </div>
            </div>
            
            <div class="form-group">
                <label for="cap-description">描述</label>
                <textarea id="cap-description" placeholder="描述這個 Capability 的用途和執行流程"></textarea>
            </div>
            
            <div class="section-title">📋 執行步驟</div>
            <div id="steps-container" class="step-list"></div>
            <button class="add-step-btn" id="btn-add-step">+ 新增步驟</button>
            
            <div class="button-group">
                <button class="btn-primary" id="btn-save">💾 儲存</button>
                <button class="btn-secondary" id="btn-open-prompt">📄 開啟 Prompt File</button>
                <button class="btn-secondary" id="btn-cancel">取消</button>
            </div>
        </div>
    </div>

    <script nonce="${nonce}">
        const vscode = acquireVsCodeApi();
        let skills = [];
        let steps = [];
        let currentCapability = null;
        let isEditing = false;
        let skillsLoaded = false;
        
        // Log helper
        function log(msg) {
            console.log('[CCM Webview]', msg);
            vscode.postMessage({ command: 'log', text: msg });
        }
        
        // ⚠️ 重要：先綁定 message listener，再發送 ready
        window.addEventListener('message', event => {
            const message = event.data;
            log('Received: ' + message.command);
            switch (message.command) {
                case 'skillsList':
                    skills = message.skills || [];
                    skillsLoaded = true;
                    log('Got ' + skills.length + ' skills');
                    document.getElementById('loading').style.display = 'none';
                    document.getElementById('skills-status').textContent = skills.length + ' Skills';
                    if (!isEditing) {
                        document.getElementById('empty-state').style.display = 'block';
                    }
                    if (isEditing) renderSteps();
                    break;
                case 'loadCapability':
                    loadCapabilityData(message.capability);
                    break;
                case 'showNewCapabilityForm':
                    showNewForm();
                    break;
            }
        });
        
        // 現在才發送 ready
        log('Webview initialized, requesting skills...');
        vscode.postMessage({ command: 'ready' });
        
        // 綁定按鈕事件
        document.getElementById('btn-new').addEventListener('click', showNewForm);
        document.getElementById('btn-add-step').addEventListener('click', addStep);
        document.getElementById('btn-save').addEventListener('click', saveCapability);
        document.getElementById('btn-open-prompt').addEventListener('click', openPromptFile);
        document.getElementById('btn-cancel').addEventListener('click', cancel);
        
        // 使用事件委派處理 steps container 的點擊事件
        document.getElementById('steps-container').addEventListener('click', function(e) {
            const target = e.target;
            if (target.tagName === 'BUTTON') {
                const action = target.dataset.action;
                const index = parseInt(target.dataset.index);
                if (action === 'move-up') moveStep(index, -1);
                else if (action === 'move-down') moveStep(index, 1);
                else if (action === 'remove') removeStep(index);
            }
        });
        
        document.getElementById('steps-container').addEventListener('change', function(e) {
            const target = e.target;
            const index = parseInt(target.dataset.index);
            const field = target.dataset.field;
            if (target.tagName === 'SELECT') {
                updateStepSkill(index, target.value);
            } else if (target.tagName === 'INPUT') {
                if (field === 'title') updateStepTitle(index, target.value);
                else if (field === 'output') updateStepOutput(index, target.value);
            } else if (target.tagName === 'TEXTAREA') {
                if (field === 'tasks') updateStepTasks(index, target.value);
                else if (field === 'completionCriteria') updateStepCompletionCriteria(index, target.value);
            }
        });
        
        function showNewForm() {
            log('showNewForm called, skills: ' + skills.length);
            document.getElementById('loading').style.display = 'none';
            document.getElementById('empty-state').style.display = 'none';
            document.getElementById('capability-form').style.display = 'block';
            document.getElementById('form-title').textContent = '新增 Capability';
            document.getElementById('cap-id').value = '';
            document.getElementById('cap-id').disabled = false;
            document.getElementById('cap-name').value = '';
            document.getElementById('cap-description').value = '';
            steps = [];
            currentCapability = null;
            isEditing = true;
            renderSteps();
        }
        
        function loadCapabilityData(capability) {
            if (!capability) return;
            log('Loading capability: ' + capability.id);
            currentCapability = capability;
            document.getElementById('loading').style.display = 'none';
            document.getElementById('empty-state').style.display = 'none';
            document.getElementById('capability-form').style.display = 'block';
            document.getElementById('form-title').textContent = '編輯: ' + (capability.name || capability.id);
            document.getElementById('cap-id').value = capability.id;
            document.getElementById('cap-id').disabled = true;
            document.getElementById('cap-name').value = capability.name || '';
            document.getElementById('cap-description').value = capability.description || '';
            steps = (capability.steps || []).map((s, i) => ({
                order: s.order || i + 1,
                skillId: s.skillId,
                title: s.title || '',
                tasks: Array.isArray(s.tasks) ? s.tasks.join('\n') : (s.tasks || ''),
                output: s.output || '',
                completionCriteria: Array.isArray(s.completionCriteria) ? s.completionCriteria.join('\n') : (s.completionCriteria || '')
            }));
            isEditing = true;
            renderSteps();
        }
        
        function renderSteps() {
            const container = document.getElementById('steps-container');
            log('renderSteps called, steps: ' + steps.length + ', skills: ' + skills.length);
            
            if (steps.length === 0) {
                container.innerHTML = '<p style="color: var(--vscode-descriptionForeground); text-align: center; padding: 20px;">尚未新增步驟，點擊下方「+ 新增步驟」開始</p>';
                return;
            }
            
            const skillOptions = skills.map(s => 
                '<option value="' + s.id + '">' + s.name + ' (' + s.id + ')</option>'
            ).join('');
            
            container.innerHTML = steps.map((step, index) => {
                const selectedSkill = skills.find(s => s.id === step.skillId);
                const skillDesc = selectedSkill ? selectedSkill.description : '';
                
                return '<div class="step-item" style="display: block;">' +
                    '<div style="display: flex; align-items: center; gap: 15px;">' +
                        '<div class="step-number">' + (index + 1) + '</div>' +
                        '<div style="flex: 1;">' +
                            '<select data-index="' + index + '">' +
                                '<option value="">選擇 Skill...</option>' +
                                skillOptions.replace('value="' + step.skillId + '"', 'value="' + step.skillId + '" selected') +
                            '</select>' +
                            (skillDesc ? '<div class="skill-info">📖 ' + skillDesc + '</div>' : '') +
                        '</div>' +
                        '<div class="step-actions">' +
                            '<button class="btn-icon" data-action="move-up" data-index="' + index + '"' + (index === 0 ? ' disabled' : '') + ' title="上移">↑</button>' +
                            '<button class="btn-icon" data-action="move-down" data-index="' + index + '"' + (index === steps.length - 1 ? ' disabled' : '') + ' title="下移">↓</button>' +
                            '<button class="btn-icon btn-danger" data-action="remove" data-index="' + index + '" title="刪除">×</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="step-details">' +
                        '<div class="form-group">' +
                            '<label>步驟標題</label>' +
                            '<input type="text" placeholder="例如：搜尋文獻" value="' + (step.title || '').replace(/"/g, '&quot;') + '" data-index="' + index + '" data-field="title">' +
                        '</div>' +
                        '<div class="form-group">' +
                            '<label>執行任務 (換行分隔)</label>' +
                            '<textarea placeholder="描述這個步驟要完成的任務..." data-index="' + index + '" data-field="tasks">' + (step.tasks || '') + '</textarea>' +
                        '</div>' +
                        '<div class="form-group">' +
                            '<label>預期輸出</label>' +
                            '<input type="text" placeholder="例如：PMID 清單" value="' + (step.output || '').replace(/"/g, '&quot;') + '" data-index="' + index + '" data-field="output">' +
                        '</div>' +
                        '<div class="form-group">' +
                            '<label>✅ 完成條件 (換行分隔)</label>' +
                            '<textarea placeholder="例如：找到至少 10 篇相關文獻" data-index="' + index + '" data-field="completionCriteria">' + (step.completionCriteria || '') + '</textarea>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }).join('');
        }
        
        function addStep() {
            steps.push({ order: steps.length + 1, skillId: '', title: '', tasks: '', output: '', completionCriteria: '' });
            renderSteps();
            // 滾動到最下方
            const container = document.getElementById('steps-container');
            if (container.lastElementChild) {
                container.lastElementChild.scrollIntoView({ behavior: 'smooth' });
            }
        }
        
        function removeStep(index) {
            steps.splice(index, 1);
            steps.forEach((s, i) => s.order = i + 1);
            renderSteps();
        }
        
        function moveStep(index, direction) {
            const newIndex = index + direction;
            if (newIndex < 0 || newIndex >= steps.length) return;
            [steps[index], steps[newIndex]] = [steps[newIndex], steps[index]];
            steps.forEach((s, i) => s.order = i + 1);
            renderSteps();
        }
        
        function updateStepSkill(index, skillId) {
            steps[index].skillId = skillId;
            const skill = skills.find(s => s.id === skillId);
            if (skill && !steps[index].title) {
                steps[index].title = skill.name;
            }
            renderSteps(); // Re-render to show skill description
        }
        
        function updateStepTitle(index, title) {
            steps[index].title = title;
        }
        
        function updateStepTasks(index, tasks) {
            steps[index].tasks = tasks;
        }
        
        function updateStepOutput(index, output) {
            steps[index].output = output;
        }
        
        function updateStepCompletionCriteria(index, criteria) {
            steps[index].completionCriteria = criteria;
        }
        
        function saveCapability() {
            const id = document.getElementById('cap-id').value.trim();
            const name = document.getElementById('cap-name').value.trim();
            const description = document.getElementById('cap-description').value.trim();
            
            if (!id) { 
                alert('請輸入 ID'); 
                document.getElementById('cap-id').focus();
                return; 
            }
            if (!/^[a-z0-9_-]+$/.test(id)) {
                alert('ID 只能包含小寫字母、數字、底線和連字號');
                document.getElementById('cap-id').focus();
                return;
            }
            if (!name) { 
                alert('請輸入名稱'); 
                document.getElementById('cap-name').focus();
                return; 
            }
            if (steps.length === 0 || !steps.some(s => s.skillId)) {
                alert('請至少新增一個有選擇 Skill 的步驟');
                return;
            }
            
            const capability = {
                id,
                name,
                description,
                steps: steps.filter(s => s.skillId).map((s, i) => ({
                    order: i + 1,
                    skillId: s.skillId,
                    title: s.title || s.skillId,
                    tasks: s.tasks ? s.tasks.split('\n').filter(t => t.trim()) : [],
                    output: s.output || '',
                    completionCriteria: s.completionCriteria ? s.completionCriteria.split('\n').filter(c => c.trim()) : []
                }))
            };
            
            log('Saving: ' + JSON.stringify(capability));
            
            vscode.postMessage({
                command: currentCapability ? 'saveCapability' : 'createCapability',
                capability
            });
            
            currentCapability = capability;
        }
        
        function openPromptFile() {
            vscode.postMessage({ command: 'openPromptFile' });
        }
        
        function cancel() {
            document.getElementById('empty-state').style.display = 'block';
            document.getElementById('capability-form').style.display = 'none';
            isEditing = false;
        }
    </script>
</body>
</html>`;
    }
}

function getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}
