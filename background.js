chrome.runtime.onMessage.addListener(function (message, sender) {
  if (!message || message.type !== "badge" || !sender.tab) return;
  const tabId = sender.tab.id;
  const text = message.text ? String(message.text).slice(0, 4) : "";
  chrome.action.setBadgeText({ tabId: tabId, text: text });
  chrome.action.setTitle({
    tabId: tabId,
    title: message.title || "Upwork GitHub Capture"
  });
  if (text) {
    chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: "#108a00" });
  }
});
