import React, { useEffect, useState } from 'react';
import formatMessage from 'format-message';
import {FormattedMessage} from 'react-intl';
import styles from './MasterModal.css';
import bricksImg from './images/bricks.png';
import robotImg from './images/robot.png';
import microbitImg from './images/microbit.png';
import serialImg from '../connect-modal/serialTab.png';

// 卡片顺序对应 gui-logic 中从 1 开始的设备编号。新卡片放在末尾，保留前三个设备的编号。
const devices = [
  { name: 'ICBricks', img: bricksImg },
  { name: 'ICRobot', img: robotImg },
  { name: 'Microbit', img: microbitImg },
  // 使用项目已有的串口图标作为 AI Board 的设备图。
  { name: 'AI Board', img: serialImg },
];

const MasterModal = ({ onRequestClose, handleData }) => {
  // 按当前设备数恢复选中状态，兼容只保存了前三个设备的旧状态。
  const [selected, setSelected] = useState(() => devices.map((device, index) =>
    Boolean(window.masterSelectedState?.[index])
  ));
  const [isChangingDevice, setIsChangingDevice] = useState(false);

  useEffect(() => {
    window.masterSelectedState = selected;
  }, [selected]);

  const selectDevice = async (index) => {
    if (selected[index] || isChangingDevice) return;
    setIsChangingDevice(true);

    try {
      // 先清除旧设备的选中状态，再广播新状态。保留现有工具箱处理设备切换事件的顺序。
      if (selected.some(Boolean)) {
        const cleared = devices.map(() => false);
        setSelected(cleared);
        await new Promise(resolve => setTimeout(resolve, 200));
        await handleData({ type: 'close', data: { message: cleared } });
      }
      const nextSelected = devices.map((device, deviceIndex) => deviceIndex === index);
      setSelected(nextSelected);
      await new Promise(resolve => setTimeout(resolve, 1000));
      await handleData({ type: 'close', data: { message: nextSelected } });
      // 等上一台设备释放连接后再打开下一台的连接窗口，避免串口仍被旧设备占用。
      await new Promise(resolve => setTimeout(resolve, 200));
      await handleData({ type: 'open', data: { message: index + 1 } });
    } finally {
      setIsChangingDevice(false);
    }
  };

  const deselectDevice = async (index) => {
    if (!confirm(formatMessage({
      id: 'gui.alert.confirmchangemode',
      default: 'This operation will clear the workspace. Continue?',
      description: 'gui.alert.confirmchangemode'
    }))) return;

    const nextSelected = [...selected];
    nextSelected[index] = false;
    setSelected(nextSelected);
    setIsChangingDevice(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1000));
      await handleData({ type: 'close', data: { message: nextSelected } });
    } finally {
      setIsChangingDevice(false);
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h2 style={{color: 'black'}}>
            <FormattedMessage
              defaultMessage="select device"
              description="select device"
              id="gui.master.selectDevice"
            />
          </h2>
          <button
            type="button"
            className={styles.closeButton}
            disabled={isChangingDevice}
            onClick={onRequestClose}
            aria-label={formatMessage({ id: 'gui.cards.close', default: 'Close' })}
          >
            &times;
          </button>
        </div>
        <hr />

        {/* CSS 限制每行最多三个设备。选择与取消各用独立按钮，支持键盘操作。 */}
        <ul className={styles.deviceGrid}>
          {devices.map((device, index) => (
            <li key={device.name} className={styles.cellContent}>
              <button
                type="button"
                className={styles.deviceButton}
                aria-pressed={selected[index]}
                disabled={selected[index] || isChangingDevice}
                onClick={() => selectDevice(index)}
              >
                <span className={styles.deviceName}>{device.name}</span>
                <img src={device.img} alt="" />
              </button>
              {selected[index] && (
                <>
                  <div className={styles.overlay} />
                  <button
                    type="button"
                    className={styles.closeBtn}
                    disabled={isChangingDevice}
                    onClick={() => deselectDevice(index)}
                    aria-label={`${formatMessage({ id: 'gui.prompt.cancel', default: 'Cancel' })} ${device.name}`}
                  >
                    −
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default MasterModal;
