// background.js - 插件的后台服务工作线程

console.log("美剧学习助手 Background Script 重新加载，准备就绪！");

// 监听来自 content.js 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // request: 包含发送过来的数据
    // sender: 包含发送者的信息，如 tab.id, tab.url 等
    // sendResponse: 用于向发送者回传数据

    if (request.type === "NEW_CAPTION") {
        const caption = request.caption;
        const url = request.url;

        console.log("后台接收到新字幕:", caption);
        console.log("来自 URL:", url);

        // TODO: 在这里我们将集成 AI API
        // 暂时不返回 true，因为目前还没有异步操作需要等待
        // 如果你需要异步响应（例如等待 AI 结果），必须返回 true
        // sendResponse() 可以在之后异步调用
        // return true;
    }

    // 其他类型的消息处理（如果需要，比如来自 popup.js 的消息）
});

// 其他后台事件监听（例如插件安装、更新等，目前可以不用）
// chrome.runtime.onInstalled.addListener(() => {
//     console.log("美剧学习助手插件已安装或更新。");
// });