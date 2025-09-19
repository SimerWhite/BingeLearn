document.addEventListener('DOMContentLoaded', () => {
    const apiKeyInput = document.getElementById('apiKeyInput');
    const saveButton = document.getElementById('saveButton');
    const statusDiv = document.getElementById('status');
    const testButton = document.getElementById('testButton');

    // 加载保存的密钥（显示为掩码）
    chrome.storage.local.get(['aiServiceKey'], (result) => {
        if (result.aiServiceKey) {
            // 显示掩码而不是完整密钥
            const maskedKey = result.aiServiceKey.substring(0, 8) + '*'.repeat(Math.max(0, result.aiServiceKey.length - 8));
            apiKeyInput.placeholder = `当前密钥: ${maskedKey}`;
            statusDiv.textContent = '已加载保存的密钥。点击"测试连接"验证密钥有效性。';
        } else {
            statusDiv.textContent = '请输入你的 DeepSeek API 密钥。';
        }
    });

    // 验证API密钥格式
    function validateApiKey(key) {
        if (!key || typeof key !== 'string') return false;
        if (key.length < 10) return false; // 基本长度检查
        if (!/^[a-zA-Z0-9\-_]+$/.test(key)) return false; // 基本字符检查
        return true;
    }

    // 测试API连接
    async function testApiConnection(apiKey) {
        try {
            const response = await fetch('https://api.deepseek.com/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: "deepseek-chat",
                    messages: [{ role: "user", content: "测试连接" }],
                    max_tokens: 10
                })
            });
            return response.ok;
        } catch (error) {
            console.error('API连接测试失败:', error);
            return false;
        }
    }

    // 保存按钮事件
    saveButton.addEventListener('click', async () => {
        const apiKey = apiKeyInput.value.trim();

        if (!apiKey) {
            statusDiv.textContent = '请输入API密钥！';
            statusDiv.className = 'error';
            return;
        }

        if (!validateApiKey(apiKey)) {
            statusDiv.textContent = '密钥格式无效！请检查您的DeepSeek API密钥。';
            statusDiv.className = 'error';
            return;
        }

        // 显示保存中状态
        statusDiv.textContent = '正在保存密钥...';
        statusDiv.className = '';
        saveButton.disabled = true;

        try {
            await new Promise((resolve) => {
                chrome.storage.local.set({ aiServiceKey: apiKey }, resolve);
            });

            statusDiv.textContent = '密钥已成功保存！建议点击"测试连接"验证有效性。';
            statusDiv.className = 'success';
            
            // 清空输入框并更新占位符
            const maskedKey = apiKey.substring(0, 8) + '*'.repeat(Math.max(0, apiKey.length - 8));
            apiKeyInput.value = '';
            apiKeyInput.placeholder = `当前密钥: ${maskedKey}`;

            setTimeout(() => {
                statusDiv.textContent = '';
                statusDiv.className = '';
            }, 3000);
        } catch (error) {
            statusDiv.textContent = '保存密钥时发生错误！';
            statusDiv.className = 'error';
        } finally {
            saveButton.disabled = false;
        }
    });

    // 测试连接按钮事件
    if (testButton) {
        testButton.addEventListener('click', async () => {
            const result = await new Promise((resolve) => {
                chrome.storage.local.get(['aiServiceKey'], resolve);
            });

            if (!result.aiServiceKey) {
                statusDiv.textContent = '请先保存API密钥！';
                statusDiv.className = 'error';
                return;
            }

            statusDiv.textContent = '正在测试API连接...';
            statusDiv.className = '';
            testButton.disabled = true;

            const isValid = await testApiConnection(result.aiServiceKey);
            
            if (isValid) {
                statusDiv.textContent = 'API连接测试成功！密钥有效。';
                statusDiv.className = 'success';
            } else {
                statusDiv.textContent = 'API连接测试失败！请检查密钥是否正确。';
                statusDiv.className = 'error';
            }

            testButton.disabled = false;
            setTimeout(() => {
                statusDiv.textContent = '';
                statusDiv.className = '';
            }, 5000);
        });
    }
});