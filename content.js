// content.js - 用于获取页面字幕并发送给后台脚本

console.log("美剧学习助手 Content Script 已加载并准备获取字幕！");

// --- 用于 YouTube 字幕获取的函数 ---
function getYouTubeCaptionText() {
    // 尝试查找 YouTube 当前显示的字幕元素
    // 注意：这里是基于当前（假设2025年7月）YouTube页面结构的推测。
    // 如果未来YouTube页面结构变化，需要更新此选择器。
    const captionContainer = document.querySelector('.ytp-caption-window-container');
    if (!captionContainer) {
        // console.log("未找到 YouTube 字幕容器。");
        return null;
    }

    // 尝试获取所有可见的字幕段落
    // YouTube 字幕通常由多个 span 组成
    const captionSegments = captionContainer.querySelectorAll('.ytp-caption-segment');
    let currentCaption = '';
    captionSegments.forEach(segment => {
        // 确保只获取可见的文本内容
        if (segment.offsetWidth > 0 || segment.offsetHeight > 0) { // 检查元素是否可见
             // 移除可能的换行符，简化处理
            currentCaption += segment.innerText.replace(/\n/g, ' ').trim() + ' ';
        }
    });

    return currentCaption.trim();
}

// --- 通用字幕获取函数调度器 (目前只处理 YouTube) ---
function getCaption() {
    // 根据当前网页的域名来判断使用哪种字幕获取方式
    const hostname = window.location.hostname;

    if (hostname.includes('youtube.com')) { // 修正为只检查 "youtube.com"
        return getYouTubeCaptionText();
    }
    // 我们暂时不考虑其他平台，但结构留在这里
    // else if (hostname.includes('netflix.com')) {
    //     return getNetflixCaptionText();
    // }

    return null; // 未知平台
}

// --- 实时监听字幕变化并发送到后台脚本 ---
let lastSentCaption = ''; // 用于存储上次发送的字幕，避免重复发送

// 使用 MutationObserver 来监听字幕容器的 DOM 变化
const observer = new MutationObserver(mutations => {
    let caption = getCaption();
    if (caption && caption !== lastSentCaption) {
        console.log("检测到新字幕:", caption);
        // 将字幕发送给后台脚本 (background.js)
        chrome.runtime.sendMessage({
            type: "NEW_CAPTION",
            caption: caption,
            url: window.location.href
        });
        lastSentCaption = caption;
    }
});

// 尝试找到 YouTube 的字幕容器并开始观察
// 注意：如果页面加载时字幕容器还不存在，可能需要延迟或更高级的策略
function startObservingCaptions() {
    // YouTube 的字幕容器选择器
    const targetNode = document.querySelector('.ytp-caption-window-container');
    if (targetNode) {
        observer.observe(targetNode, {
            childList: true, // 监听子节点的添加或移除
            subtree: true,   // 监听所有后代节点的改变
            characterData: true // 监听文本内容的改变
        });
        console.log("MutationObserver 已启动监听 YouTube 字幕。");
    } else {
        // 如果字幕容器暂时不存在，设置一个延时重试
        // 这是一个简单的重试机制，更健壮的可能需要多次重试或更复杂的等待策略
        setTimeout(startObservingCaptions, 500); // 0.5秒后重试
        console.log("等待 YouTube 字幕容器出现...");
    }
}

// 确保页面完全加载后再启动观察者
// 'complete' 状态表示页面所有资源（包括图片）都已加载
if (document.readyState === 'complete') {
    startObservingCaptions();
} else {
    // 如果页面还没完全加载，则等待 'load' 事件
    window.addEventListener('load', startObservingCaptions);
}

// --- 接收来自 popup.js 或 background.js 的消息 (如果需要) ---
// 例如，popup.js 可以请求 content.js 获取当前字幕
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "GET_CURRENT_CAPTION") {
        const currentCaption = getCaption();
        sendResponse({ caption: currentCaption });
        return true; // 表示异步响应
    }
});