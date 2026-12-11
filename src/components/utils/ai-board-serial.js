// Web Serial 使用数字形式的 USB 标识。扫描和下载共用同一组设备标识。
export const AI_BOARD_SERIAL_FILTER = {usbVendorId: 0x303A, usbProductId: 0x1001};

let nextRequestId = 1;
const pendingUploads = new WeakMap();
let nextDeviceInfoId = 1;
const pendingDeviceInfo = new WeakMap();
const DEVICE_INFO_TIMEOUT_MS = 5000;

export const isAiBoardSerialPort = port => {
    const info = port?.getInfo();
    return info?.usbVendorId === AI_BOARD_SERIAL_FILTER.usbVendorId &&
        info.usbProductId === AI_BOARD_SERIAL_FILTER.usbProductId;
};

// 等待状态跟随串口连接，切出下载模式再返回时，按钮仍可显示同一次下载的进度。
export const getPendingAiBoardUpload = port => pendingUploads.get(port)?.promise || null;

const writeFrame = async (port, request) => {
    // 设备通过一行一条 UTF-8 JSON 接收请求。代码里的换行由 JSON 转义，末尾的 LF 用来分帧。
    const frame = new TextEncoder().encode(`${JSON.stringify(request)}\n`);
    const writer = port.writable.getWriter();
    let write;
    try {
        write = writer.write(frame);
    } finally {
        // 帧入队后释放锁，使现有断开流程可以关闭端口。写入结果仍通过 Promise 返回。
        writer.releaseLock();
    }
    await write;
};

export const uploadAiBoardCode = (port, code) => {
    const current = getPendingAiBoardUpload(port);
    if (current) return current;

    const request = {
        type: 'upload_code',
        requestId: String(nextRequestId++),
        payload: {code}
    };
    const upload = {};
    upload.promise = new Promise(resolve => {
        upload.finish = outcome => {
            if (pendingUploads.get(port) !== upload) return;
            pendingUploads.delete(port);
            resolve(outcome);
        };
    });
    // 先登记再写入，避免漏掉设备很快返回的 program_result。发送结束后继续等待程序执行结果。
    pendingUploads.set(port, upload);
    writeFrame(port, request).catch(error => upload.finish({error}));
    return upload.promise;
};

export const getAiBoardMacAddress = port => {
    if (!isAiBoardSerialPort(port) || !port.readable || !port.writable) {
        return Promise.reject(new Error('AI Board serial port is not connected'));
    }

    const current = pendingDeviceInfo.get(port);
    if (current) return current.promise;

    // 设备信息与下载共用串口。单独使用 info- 前缀，便于接收端将回执匹配到本次查询。
    const query = {requestId: `info-${nextDeviceInfoId++}`};
    let timeout;
    query.promise = new Promise((resolve, reject) => {
        query.finish = (error, macAddress) => {
            if (pendingDeviceInfo.get(port) !== query) return;
            pendingDeviceInfo.delete(port);
            clearTimeout(timeout);
            if (error) reject(error);
            else resolve(macAddress);
        };
    });
    pendingDeviceInfo.set(port, query);
    writeFrame(port, {type: 'get_device_info', requestId: query.requestId}).then(() => {
        // 串口写完后才开始计算等待时间。回执可能已经由读取循环处理完毕。
        if (pendingDeviceInfo.get(port) === query) {
            timeout = setTimeout(() => query.finish(new Error('AI Board device info request timed out')),
                DEVICE_INFO_TIMEOUT_MS);
        }
    }, query.finish);
    return query.promise;
};

const handleSerialLine = (port, line) => {
    console.log('[AI Board] 串口接收', line);
    const upload = pendingUploads.get(port);
    const deviceInfo = pendingDeviceInfo.get(port);
    if (!upload && !deviceInfo) return;

    let message;
    try {
        message = JSON.parse(line);
    } catch {
        // 固件也可能输出普通文本，原文已经记录到控制台。
        return;
    }
    // 固件将 MAC 直接放在 payload 中。类型和请求 ID 都匹配时，才交给 IoT 页使用。
    if (deviceInfo && message?.type === 'device_info' && message.requestId === deviceInfo.requestId) {
        const macAddress = message.payload;
        if (typeof macAddress === 'string' && /^[0-9A-F]{12}$/.test(macAddress)) {
            deviceInfo.finish(null, macAddress);
        } else {
            deviceInfo.finish(new Error('Invalid AI Board MAC address'));
        }
        return;
    }

    // rpc_result 表示设备已处理上传请求，按钮继续等待 program_result 给出程序执行结果。
    // program_result 没有 requestId。同一串口同一时间只等待一次下载，收到结果后结束该次等待。
    if (!upload || message?.type !== 'program_result') return;
    upload.finish({failed: message.payload?.success === false});
};

export const listenToAiBoardSerial = async port => {
    if (!port.readable || port.readable.locked) return;

    const reader = port.readable.getReader();
    // 连接弹窗关闭后继续读取。与其他设备一样登记 reader，供主动断开、拔线和切换设备时取消。
    window.__serialReader = reader;
    const decoder = new TextDecoder();
    let pending = '';
    try {
        for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
            // 串口块可能截断一行或 UTF-8 字符。保留末尾片段，下次接齐后再处理完整的一行。
            const lines = (pending + decoder.decode(chunk.value, {stream: true})).split('\n');
            pending = lines.pop();
            for (const line of lines) {
                handleSerialLine(port, line.replace(/\r$/, ''));
            }
        }
    } catch (error) {
        console.error('[AI Board] 串口读取失败', error);
    } finally {
        // 端口关闭前收到的最后一段也需要记录，即使末尾没有换行。
        pending += decoder.decode();
        if (pending) handleSerialLine(port, pending.replace(/\r$/, ''));
        // 拔线或主动断开后，结束该端口正在等待回执的请求，重新连接后即可重试。
        const disconnectError = new Error('AI Board serial reader closed');
        pendingUploads.get(port)?.finish({error: disconnectError});
        pendingDeviceInfo.get(port)?.finish(disconnectError);
        reader.releaseLock();
        if (window.__serialReader === reader) window.__serialReader = null;
    }
};
