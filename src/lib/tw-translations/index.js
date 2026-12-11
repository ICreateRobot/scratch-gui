import twTranslations from './generated-translations.json';

// iCreateCode 的 IoT 发布提示随 GUI 管理，避免在更新 TurboWarp 翻译时丢失。
const iotTranslations = {
    'zh-cn': {
        'gui.iot.publish.success': 'IoT 页面已发布',
        'gui.iot.publish.error': 'IoT 页面发布失败，请检查设备连接和 IoT 服务。',
        'iot.preview.openPage': '打开 IoT 页面',
        'iot.preview.copyUrl': '复制链接'
    },
    'zh-tw': {
        'gui.iot.publish.success': 'IoT 頁面已發布',
        'gui.iot.publish.error': 'IoT 頁面發布失敗，請檢查裝置連線與 IoT 服務。',
        'iot.preview.openPage': '開啟 IoT 頁面',
        'iot.preview.copyUrl': '複製連結'
    }
};

const addAdditionalTranslations = editorMessages => {
    for (const locale of Object.keys(editorMessages)) {
        const toMixIn = twTranslations[locale.toLowerCase()];
        if (toMixIn) {
            Object.assign(editorMessages[locale], toMixIn);
        }
    }

    for (const locale of Object.keys(iotTranslations)) {
        Object.assign(editorMessages[locale], iotTranslations[locale]);
    }

    // We reuse our `es` translations for `es-419` instead of maintaining separate translations.
    Object.assign(editorMessages['es-419'], twTranslations.es);
};

export default addAdditionalTranslations;
