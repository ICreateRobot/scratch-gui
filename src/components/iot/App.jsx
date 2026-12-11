import React, {useEffect, useRef} from 'react';
import formatMessage from 'format-message';
import {getAiBoardMacAddress, isAiBoardSerialPort} from '../utils/ai-board-serial';
import ComponentPanel from './components/ComponentPanel/ComponentPanel.jsx';
import Editor from './components/Editor/Editor.jsx';
import PropertyPanel from './components/PropertyPanel/PropertyPanel.jsx';
import Preview from './components/Preview/Preview.jsx';
import Header from './components/Header/Header.jsx';
import {publishAiBoardIoTProject} from './publish-project';
import useStore from './stores/useStore.js';
import styles from './App.css'

const showToast = (type, message) => {
  window.dispatchEvent(new CustomEvent('gui-toast', {detail: {type, message}}));
};

function App({isAiBoard, runIoTProject, chartRenderer}) {
  // 托管运行回调用于原有的项目预览和二维码入口。
  const canRunProject = typeof runIoTProject === 'function';
  const isPublishing = useStore(state => state.isPublishingAiBoard);
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (isAiBoard) useStore.getState().stopPreview();
    };
  }, [isAiBoard]);

  const handleAiBoardRun = async showQrCode => {
    // 状态保存在画布 store 中。切换标签再回来时，两个按钮仍会等待同一次发布完成。
    const editor = useStore.getState();
    if (editor.isPublishingAiBoard) return;
    editor.stopPreview();

    // 使用连接窗口已经打开的串口。确认设备型号及读写状态后再发送查询。
    const port = window.__serialPort;
    if (!port?.readable || !port.writable || !isAiBoardSerialPort(port)) {
      showToast('warning', formatMessage({id: 'gui.firmware.microbitDisconnect', default: 'No device connected'}));
      return;
    }

    // 点下按钮时保存本次发布的布局，串口回执到达前继续编辑也不会改变这次提交。
    const projectData = editor.getPublishData();
    useStore.setState({isPublishingAiBoard: true});
    try {
      // 串口模块按请求 ID 确认本次读取的 MAC，再用它在服务端创建或更新访客页。
      const macAddress = await getAiBoardMacAddress(port);
      const previewUrl = await publishAiBoardIoTProject(macAddress, projectData);
      // 两个入口提交同一份布局，二维码入口在服务器确认保存后才打开弹层。
      // 如果期间已退出下载模式，旧画布的发布结果无需显示在新画布上。
      if (useStore.getState().canvasRevision !== editor.canvasRevision) return;
      if (showQrCode && isMounted.current) editor.showPreview(previewUrl);
      showToast('success', formatMessage({id: 'gui.iot.publish.success', default: 'IoT page published'}));
    } catch (error) {
      console.error('[AI Board] IoT 页面发布失败', error);
      if (useStore.getState().canvasRevision !== editor.canvasRevision) return;
      showToast('error', formatMessage({
        id: 'gui.iot.publish.error',
        default: 'Could not publish the IoT page. Check the device connection and IoT server.'
      }));
    } finally {
      // 串口或网络出错时也释放发布状态，用户可以从任一入口重试。
      useStore.setState({isPublishingAiBoard: false});
    }
  };


  return (
    <div className={styles.app}>

     
      <Header
        isPublishing={isPublishing}
        onAiBoardRun={isAiBoard ? handleAiBoardRun : undefined}
        runIoTProject={runIoTProject}
      />

      <div className={styles.appContent}>
        <ComponentPanel />
        <Editor chartRenderer={chartRenderer} />
        <PropertyPanel />
      </div>
      
      {(isAiBoard || canRunProject) && <Preview />}
    </div>
  );
}

export default App;
