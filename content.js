// content.js - 用于获取页面字幕并发送给后台脚本，并显示AI结果

console.log("美剧学习助手 Content Script 已加载并准备获取字幕！");

// --- UI 元素创建函数 ---
function createStudyPanel() {
    let panel = document.getElementById('binge-learn-study-panel');
    if (panel) {
        return panel; // 如果已存在，直接返回
    }

    panel = document.createElement('div');
    panel.id = 'binge-learn-study-panel';
    // 基础样式，你可以根据需要美化它
    panel.style.position = 'fixed'; // 固定位置
    panel.style.top = '10%'; // 距离顶部10%
    panel.style.right = '20px'; // 距离右侧20px
    panel.style.width = '300px'; // 面板宽度
    panel.style.height = 'auto'; // 高度自适应
    panel.style.maxHeight = '80%'; // 最大高度
    panel.style.backgroundColor = 'rgba(255, 255, 255, 0.9)'; // 半透明白色背景
    panel.style.border = '1px solid #ddd';
    panel.style.borderRadius = '8px';
    panel.style.padding = '15px';
    panel.style.boxShadow = '0 4px 8px rgba(0,0,0,0.2)';
    panel.style.zIndex = '99999'; // 确保在最上层
    panel.style.overflowY = 'auto'; // 内容超出时滚动
    panel.style.color = '#333';
    panel.style.fontSize = '14px';
    panel.style.lineHeight = '1.6';

    // 添加标题
    const title = document.createElement('h3');
    title.textContent = '学习助手分析';
    title.style.margin = '0 0 10px 0';
    title.style.color = '#4CAF50';
    panel.appendChild(title);

    // 添加内容显示区域
    const contentArea = document.createElement('div');
    contentArea.id = 'binge-learn-content-area';
    panel.appendChild(contentArea);

    document.body.appendChild(panel);
    return panel;
}

// 更新学习面板内容的函数
function updateStudyPanelContent(data) {
    const panel = createStudyPanel(); // 确保面板存在
    const contentArea = document.getElementById('binge-learn-content-area');
    if (contentArea) {
        // AI返回的内容通常是Markdown格式，可以直接赋值
        // contentArea.innerHTML = marked.parse(data); // 如果使用了marked库，请引入 marked.js
        contentArea.textContent = data; // 暂时用textContent，如果你还没有引入marked库
    }
}

function displayErrorMessage(message) {
    const panel = createStudyPanel();
    const contentArea = document.getElementById('binge-learn-content-area');
    if (contentArea) {
        // 安全地创建错误消息，防止XSS攻击
        const errorElement = document.createElement('p');
        errorElement.style.color = 'red';
        errorElement.style.fontWeight = 'bold';
        errorElement.textContent = `错误: ${message}`; // 使用textContent而不是innerHTML
        contentArea.textContent = ''; // 安全地清空之前的内容
        contentArea.appendChild(errorElement);
    }
}


// --- 用于 YouTube 字幕获取的函数 ---
function getYouTubeCaptionText() {
    const captionContainer = document.querySelector('.ytp-caption-window-container');
    if (!captionContainer) {
        return null;
    }
    const captionSegments = captionContainer.querySelectorAll('.ytp-caption-segment');
    let currentCaption = '';
    captionSegments.forEach(segment => {
        if (segment.offsetWidth > 0 || segment.offsetHeight > 0) {
            currentCaption += segment.innerText.replace(/\n/g, ' ').trim() + ' ';
        }
    });
    return currentCaption.trim();
}

// --- 输入验证函数 ---
function validateCaption(caption) {
    if (!caption || typeof caption !== 'string') return false;
    if (caption.length > 1000) return false; // 限制字幕长度，防止API调用成本过高
    if (caption.length < 3) return false; // 过短的字幕通常没有分析价值
    // 基本的XSS和注入攻击防护
    if (/<script|javascript:|data:|on\w+=/i.test(caption)) return false;
    return true;
}

// --- 通用字幕获取函数调度器 (目前只处理 YouTube) ---
function getCaption() {
    const hostname = window.location.hostname;
    // 使用新的、更简洁的 YouTube 域名匹配模式
    if (hostname.includes('youtube.com')) {
        return getYouTubeCaptionText();
    }
    return null;
}

// --- 实时监听字幕变化并发送到后台脚本 ---
let lastSentCaption = '';
let lastSentTime = 0;
const MIN_INTERVAL = 2000; // 最小发送间隔2秒，防止频繁调用API

const observer = new MutationObserver(mutations => {
    let caption = getCaption();
    const currentTime = Date.now();
    
    // 验证字幕内容和发送频率
    if (caption && 
        caption !== lastSentCaption && 
        validateCaption(caption) && 
        (currentTime - lastSentTime) >= MIN_INTERVAL) {
        
        console.log("检测到新字幕:", caption);
        chrome.runtime.sendMessage({
            type: "NEW_CAPTION",
            caption: caption,
            url: window.location.href
        });
        lastSentCaption = caption;
        lastSentTime = currentTime;
    }
});

let captionObservationAttempts = 0;
const MAX_CAPTION_ATTEMPTS = 60; // 最多尝试30秒 (60次 * 500ms)

function startObservingCaptions() {
    const targetNode = document.querySelector('.ytp-caption-window-container');
    if (targetNode) {
        observer.observe(targetNode, {
            childList: true,
            subtree: true,
            characterData: true
        });
        console.log("MutationObserver 已启动监听 YouTube 字幕。");
        captionObservationAttempts = 0; // 重置计数器
    } else if (captionObservationAttempts < MAX_CAPTION_ATTEMPTS) {
        captionObservationAttempts++;
        setTimeout(startObservingCaptions, 500);
        console.log(`等待 YouTube 字幕容器出现... (尝试 ${captionObservationAttempts}/${MAX_CAPTION_ATTEMPTS})`);
    } else {
        console.log("已达到最大尝试次数，停止等待字幕容器。");
    }
}

if (document.readyState === 'complete') {
    startObservingCaptions();
} else {
    window.addEventListener('load', startObservingCaptions);
}

// --- 接收来自 popup.js 或 background.js 的消息 (如果需要) ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "GET_CURRENT_CAPTION") {
        const currentCaption = getCaption();
        sendResponse({ caption: currentCaption });
        return true; 
    } else if (request.type === "AI_RESPONSE") { 
        console.log("Content Script 收到 AI 响应:", request.data);
        updateStudyPanelContent(request.data); 
    } else if (request.type === "AI_ERROR") { 
        console.error("Content Script 收到 AI 错误:", request.error);
        displayErrorMessage(request.error); 
    }
});