import React from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {FormattedMessage, injectIntl} from 'react-intl';
import useStore from '../../stores/useStore';
import styles from './Preview.css';

const Preview = ({intl}) => {
    const {
        qrCodeUrl,
        serverUrl,
        isRunning,
        stopPreview
    } = useStore();

    if (!isRunning) {
        return null;
    }

    const qrLabel = intl.formatMessage({id: 'gui.connect.qrName', defaultMessage: 'QR code'});
    // 编辑器、手机和剪贴板使用同一个完整的访客地址。只有 HTTP(S) 地址才可以直接打开或生成二维码。
    const canOpenPage = /^https?:\/\//i.test(serverUrl);
    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(serverUrl);
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div className={styles.qrPopup}>
            <button
                aria-label={intl.formatMessage({id: 'gui.cards.close', defaultMessage: 'Close'})}
                className={styles.closeBtn}
                onClick={stopPreview}
                type="button"
            >
                ×
            </button>

            <div className={styles.qrContainer}>
                {/* 旧宿主可以继续提供二维码图片。AI Board 直接在浏览器里把访客地址编码成二维码。 */}
                {qrCodeUrl && (
                    <img
                        alt={qrLabel}
                        className={styles.qrCode}
                        src={qrCodeUrl}
                    />
                )}
                {!qrCodeUrl && canOpenPage && (
                    <QRCodeSVG
                        className={styles.qrCode}
                        marginSize={4}
                        size={180}
                        title={qrLabel}
                        value={serverUrl}
                    />
                )}
            </div>

            {canOpenPage && (
                <a
                    className={styles.openLink}
                    href={serverUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                >
                    <FormattedMessage
                        defaultMessage="Open IoT page"
                        description="Link to the published IoT page in the QR code popup"
                        id="iot.preview.openPage"
                    />
                </a>
            )}
            <button
                className={styles.copyBtn}
                onClick={handleCopy}
                type="button"
            >
                <FormattedMessage
                    defaultMessage="Copy URL"
                    description="Button to copy the published IoT page URL"
                    id="iot.preview.copyUrl"
                />
            </button>
        </div>
    );
};

export default injectIntl(Preview);
