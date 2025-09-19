// background.js - 插件的后台服务工作线程

console.log("美剧学习助手 Background Script 重新加载，准备就绪！");

const DEEPSEEK_API_KEY_STORAGE_KEY = 'aiServiceKey'; // 你的 options.js 中保存的键名 (保持通用 aiServiceKey)
const CACHE_KEY_PREFIX = 'caption_cache_';
const CACHE_EXPIRY_TIME = 24 * 60 * 60 * 1000; // 24小时缓存过期时间

// --- 缓存管理函数 ---
async function getCachedResponse(caption) {
    const cacheKey = CACHE_KEY_PREFIX + btoa(caption).substring(0, 50); // 使用base64编码的前50个字符作为键
    const result = await chrome.storage.local.get([cacheKey]);
    const cached = result[cacheKey];
    
    if (cached && (Date.now() - cached.timestamp) < CACHE_EXPIRY_TIME) {
        console.log("使用缓存的AI响应");
        return cached.response;
    }
    return null;
}

async function setCachedResponse(caption, response) {
    const cacheKey = CACHE_KEY_PREFIX + btoa(caption).substring(0, 50);
    await chrome.storage.local.set({
        [cacheKey]: {
            response: response,
            timestamp: Date.now()
        }
    });
}

// --- 输入验证和清理函数 ---
function sanitizePrompt(caption) {
    if (!caption || typeof caption !== 'string') return '';
    // 移除潜在的危险字符和过长的内容
    return caption
        .replace(/[<>\"'&]/g, '') // 移除HTML特殊字符
        .substring(0, 1000) // 限制长度
        .trim();
}

// --- 调用 AI API 的通用函数 (以 DeepSeek API 为例) ---
async function callAIApi(prompt) {
    console.log("进入callaiapi函数。");
    
    // 输入验证
    const sanitizedPrompt = sanitizePrompt(prompt);
    if (!sanitizedPrompt) {
        return { error: "Invalid prompt content" };
    }
    
    let apiKey;
    try {
        // 从本地存储获取 API 密钥
        const result = await chrome.storage.local.get([DEEPSEEK_API_KEY_STORAGE_KEY]);
        apiKey = result[DEEPSEEK_API_KEY_STORAGE_KEY];
        console.log("APIkey是否获取到？",!!apiKey);

        if (!apiKey || apiKey.length < 10) { // 基本的API密钥长度验证
            console.error("DeepSeek API 密钥未设置或无效！请在插件设置中输入密钥。");
            return { error: "API Key not set or invalid" };
        }

        console.log("开始发送 DeepSeek API 请求...");

        // DeepSeek API 的端点 URL
        const API_URL = `https://api.deepseek.com/chat/completions`;

        // 构建请求体，遵循 DeepSeek (OpenAI-like) 格式
        const requestBody = {
            model: "deepseek-chat",
            messages: [
                { role: "user", content: sanitizedPrompt }
            ],
            stream: false,
            max_tokens: 1500, // 限制响应长度
            temperature: 0.7  // 控制响应的随机性
        };

        // 添加请求超时控制
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30秒超时

        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify(requestBody),
            signal: controller.signal
        });

        clearTimeout(timeoutId);
        console.log("DeepSeek API 响应状态:", response.status);

        if (!response.ok) {
            let errorMessage = `API request failed: ${response.status}`;
            try {
                const errorData = await response.json();
                console.error("DeepSeek API 请求失败:", response.status, errorData);
                errorMessage += ` - ${errorData.error?.message || JSON.stringify(errorData)}`;
            } catch (e) {
                errorMessage += ` - Unable to parse error response`;
            }
            return { error: errorMessage };
        }

        const data = await response.json();
        console.log("DeepSeek API 原始响应数据:", data);
        
        // 提取生成的内容
        if (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) {
            return data.choices[0].message.content;
        } else {
            return { error: "No content generated or unexpected API response structure." };
        }

    } catch (error) {
        if (error.name === 'AbortError') {
            console.error("DeepSeek API 请求超时");
            return { error: "API request timeout" };
        }
        console.error("调用 DeepSeek API 时发生错误:", error);
        return { error: `Error calling DeepSeek API: ${error.message}` };
    }
}

// --- 监听来自 content.js 的消息 ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "NEW_CAPTION") {
        const caption = request.caption;
        const url = request.url;

        console.log("后台接收到新字幕:", caption);
        console.log("来自 URL:", url);

        // 异步处理字幕分析
        (async () => {
            try {
                // 首先检查缓存
                const cachedResponse = await getCachedResponse(caption);
                if (cachedResponse) {
                    console.log("使用缓存的响应");
                    try {
                        chrome.tabs.sendMessage(sender.tab.id, {
                            type: "AI_RESPONSE",
                            data: cachedResponse,
                            originalCaption: caption,
                            fromCache: true
                        });
                    } catch (error) {
                        console.error("发送缓存响应消息失败:", error);
                    }
                    return;
                }

                // 构建 AI 的提示语
                const aiPrompt = `你是一个美剧学习助手，请根据以下字幕内容，总结其主要含义，并指出其中对英语学习者有用的地道表达或俚语，给出它们的中文解释和使用场景。请用清晰的列表或分点格式呈现：\n\n字幕内容："${caption}"`;

                // 调用 AI API
                const aiResult = await callAIApi(aiPrompt);
                
                if (aiResult.error) {
                    console.error("AI 处理字幕失败:", aiResult.error);
                    try {
                        chrome.tabs.sendMessage(sender.tab.id, {
                            type: "AI_ERROR",
                            error: aiResult.error,
                            originalCaption: caption
                        });
                    } catch (error) {
                        console.error("发送AI错误消息失败:", error);
                    }
                } else {
                    console.log("AI 处理结果:", aiResult);
                    
                    // 缓存成功的响应
                    await setCachedResponse(caption, aiResult);
                    
                    try {
                        chrome.tabs.sendMessage(sender.tab.id, {
                            type: "AI_RESPONSE",
                            data: aiResult,
                            originalCaption: caption,
                            fromCache: false
                        });
                    } catch (error) {
                        console.error("发送AI响应消息失败:", error);
                    }
                }
            } catch (error) {
                console.error("处理字幕时发生错误:", error);
                try {
                    chrome.tabs.sendMessage(sender.tab.id, {
                        type: "AI_ERROR",
                        error: `Processing error: ${error.message}`,
                        originalCaption: caption
                    });
                } catch (msgError) {
                    console.error("发送处理错误消息失败:", msgError);
                }
            }
        })();
        
        return true; // 保持消息通道开放用于异步响应
    }
});