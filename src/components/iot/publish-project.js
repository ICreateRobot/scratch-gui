import {serviceOrigin} from '../../../iot-service.config';

const PUBLISH_TIMEOUT_MS = 15000;

export const publishAiBoardIoTProject = async (mac, data) => {
    const service = new URL(serviceOrigin);
    // webpack-dev-server 的 HTTPS 页面通过同源代理访问局域网服务。静态部署直接使用配置的服务地址。
    const endpoint = process.env.ICREATE_IOT_DEV_PROXY ? '/__icreatecode_iot/project' : new URL('/iot/project', service);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PUBLISH_TIMEOUT_MS);
    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({mac, data}),
            signal: controller.signal
        });
        if (!response.ok) throw new Error(`IoT publishing failed (HTTP ${response.status})`);

        const result = await response.json();
        if (!result || result.success !== true || result.previewUrl !== `/preview/${mac}`) {
            throw new Error('IoT service returned an invalid preview URL');
        }

        // 服务返回相对路径。用服务自身的地址补全，手机扫码和浏览器打开时共用该访客链接。
        return new URL(result.previewUrl, service).href;
    } finally {
        clearTimeout(timeout);
    }
};
