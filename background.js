// background.js - 插件的后台服务工作线程

console.log("美剧学习助手 Background Script 重新加载，准备就绪！");

const DEEPSEEK_API_KEY_STORAGE_KEY = 'aiServiceKey'; // 你的 options.js 中保存的键名 (保持通用 aiServiceKey)

// --- 调用 AI API 的通用函数 (以 DeepSeek API 为例) ---
async function callAIApi(prompt) {
    console.log("进入callaiapi函数。");
    let apiKey;
    try {
        // 从本地存储获取 API 密钥
        const result = await chrome.storage.local.get([DEEPSEEK_API_KEY_STORAGE_KEY]);
        apiKey = result[DEEPSEEK_API_KEY_STORAGE_KEY];
        console.log("APIkey是否获取到？",!!apiKey);

        if (!apiKey) {
            console.error("DeepSeek API 密钥未设置！请在插件设置中输入密钥。");
            return { error: "API Key not set" };
        }

        console.log("开始发送 DeepSeek API 请求...");

        // DeepSeek API 的端点 URL
        // 注意：这是 DeepSeek 官方文档中常用的 Chat Completions API 端点
        const API_URL = `https://api.deepseek.com/chat/completions`;

        // 构建请求体，遵循 DeepSeek (OpenAI-like) 格式
        const requestBody = {
            model: "deepseek-chat", // 使用 DeepSeek 的对话模型名称，例如 "deepseek-chat" 或 "deepseek-coder"
                                    // 检查 DeepSeek 官方文档以获取最新的模型名称
            messages: [
                { role: "user", content: prompt } // 用户的提示语
            ],
            stream: false // 通常在非实时流式传输时设置为 false
            // 还可以添加 max_tokens, temperature 等参数
        };

        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}` // 认证头，包含你的 API 密钥
            },
            body: JSON.stringify(requestBody)
        });
        console.log("DeepSeek API 响应状态:", response.status);

        if (!response.ok) {
            const errorData = await response.json(); // DeepSeek 错误响应通常是 JSON 格式
            console.error("DeepSeek API 请求失败:", response.status, errorData);
            return { error: `API request failed: ${response.status} - ${JSON.stringify(errorData)}` };
        }

        const data = await response.json();
        console.log("DeepSeek API 原始响应数据:", data);
        // 提取 DeepSeek (OpenAI-like) API 生成的文本内容
        // 响应结构通常是 data.choices[0].message.content
        return data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content ?
               data.choices[0].message.content :
               { error: "No content generated or unexpected DeepSeek API response structure." };

    } catch (error) {
        console.error("调用 DeepSeek API 时发生错误:", error);
        return { error: `Error calling DeepSeek API: ${error.message}` };
    }
}

// --- 监听来自 content.js 的消息 (保持不变) ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "NEW_CAPTION") {
        const caption = request.caption;
        const url = request.url;

        console.log("后台接收到新字幕:", caption);
        console.log("来自 URL:", url);

        // 构建 AI 的提示语
        const aiPrompt = `你是一个美剧学习助手，请根据以下字幕内容，总结其主要含义，并指出其中对英语学习者有用的地道表达或俚语，给出它们的中文解释和使用场景。请用清晰的列表或分点格式呈现：\n\n字幕内容："${caption}"`;

        // 调用 AI API
        callAIApi(aiPrompt)
            .then(aiResult => {
                if (aiResult.error) {
                    console.error("AI 处理字幕失败:", aiResult.error);
                    chrome.tabs.sendMessage(sender.tab.id,{
                        type:"AI_ERROR",
                        error: aiResult.error,
                        originalCaption: caption
                    });
                } else {
                    console.log("AI 处理结果:", aiResult);
                    chrome.tabs.sendMessage(sender.tab.id, {
                        type: "AI_RESPONSE",
                         data: aiResult,
                         originalCaption: caption
                     });
                }
            })
            .catch(error => {
                console.error("DeepSeek API 调用 promise 错误:", error);
                chrome.tabs.sendMessage(sender.tab.id, {
                    type: "AI_ERROR",
                    error: `API promise error: ${error.message}`,
                    originalCaption: caption
                });
            });
            
        return true;
    }
});