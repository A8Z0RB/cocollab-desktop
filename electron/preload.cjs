const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("brandApi", {
  getState: () => ipcRenderer.invoke("brand:getState"),
  login: (payload) => ipcRenderer.invoke("brand:login", payload),
  loginWithKey: (payload) => ipcRenderer.invoke("brand:loginWithKey", payload),
  refreshBalance: () => ipcRenderer.invoke("brand:refreshBalance"),
  logout: () => ipcRenderer.invoke("brand:logout"),
  openExternal: (url) => ipcRenderer.invoke("brand:openExternal", url),
  onDshStatus: (cb) => {
    const listener = (_event, status) => cb(status);
    ipcRenderer.on("dsh:status", listener);
    return () => ipcRenderer.removeListener("dsh:status", listener);
  },
});
