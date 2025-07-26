document.addEventListener('DOMContentLoaded', () => {
    const apiKeyInput = document.getElementById('apiKeyInput'); // 更改ID
    const saveButton = document.getElementById('saveButton');
    const statusDiv = document.getElementById('status');

    chrome.storage.local.get(['aiServiceKey'], (result) => { // 更改存储键名
        if (result.aiServiceKey) {
            apiKeyInput.value = result.aiServiceKey;
            statusDiv.textContent = '已加载保存的密钥。';
        } else {
            statusDiv.textContent = '请输入你的 AI 服务密钥。';
        }
    });

    saveButton.addEventListener('click', () => {
        const apiKey = apiKeyInput.value.trim(); // 使用新变量名

        if (apiKey) {
            chrome.storage.local.set({ aiServiceKey: apiKey }, () => { // 更改存储键名
                statusDiv.textContent = '密钥已成功保存！';
                statusDiv.className = 'success';
                setTimeout(() => {
                    statusDiv.textContent = '';
                }, 3000);
            });
        } else {
            statusDiv.textContent = '请输入有效的密钥！';
            statusDiv.className = 'error';
        }
    });
});