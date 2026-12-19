const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("brandApi", {
  getState: () => ipcRenderer.invoke("brand:getState"),
  onExtract: (fn) => ipcRenderer.on("study:extract", async (_, token, name, bytes) => {
    try { ipcRenderer.send("study:result",token,{text:await fn(new File([bytes],name))}); }
    catch (e) { ipcRenderer.send("study:result",token,{error:e.message}); }
  }),
  login: (payload) => ipcRenderer.invoke("brand:login", payload),
  loginWithKey: (payload) => ipcRenderer.invoke("brand:loginWithKey", payload),
  sendCode: (payload) => ipcRenderer.invoke("brand:sendCode", payload),
  register: (payload) => ipcRenderer.invoke("brand:register", payload),
  refreshBalance: () => ipcRenderer.invoke("brand:refreshBalance"),
  redeemCode: (payload) => ipcRenderer.invoke("brand:redeemCode", payload),
  setModalOpen: (open) => ipcRenderer.invoke("brand:setModalOpen", open),
  setImageModel: (model) => ipcRenderer.invoke("brand:setImageModel", model),
  checkUpdates: () => ipcRenderer.invoke("brand:checkUpdates"),
  getCuaState: () => ipcRenderer.invoke("brand:getCuaState"),
  setCuaEnabled: (enabled) => ipcRenderer.invoke("brand:setCuaEnabled", enabled),
  logout: () => ipcRenderer.invoke("brand:logout"),
  openExternal: (url) => ipcRenderer.invoke("brand:openExternal", url),
  windowMinimize: () => ipcRenderer.invoke("window:minimize"),
  windowToggleMaximize: () => ipcRenderer.invoke("window:toggleMaximize"),
  windowClose: () => ipcRenderer.invoke("window:close"),
  onWindowState: (cb) => {
    const listener = (_event, state) => cb(state);
    ipcRenderer.on("window:state", listener);
    return () => ipcRenderer.removeListener("window:state", listener);
  },
  onDshStatus: (cb) => {
    const listener = (_event, status) => cb(status);
    ipcRenderer.on("dsh:status", listener);
    return () => ipcRenderer.removeListener("dsh:status", listener);
  },
  onStateUpdated: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on("brand:stateUpdated", listener);
    return () => ipcRenderer.removeListener("brand:stateUpdated", listener);
  },
  onCuaUpdated: (cb) => {
    const listener = (_event, state) => cb(state);
    ipcRenderer.on("brand:cuaUpdated", listener);
    return () => ipcRenderer.removeListener("brand:cuaUpdated", listener);
  },
});
