chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "open-review") {
    chrome.tabs.create({ url: chrome.runtime.getURL("analyze.html") });
  }
});
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("analyze.html") });
});
