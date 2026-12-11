/**
 * 使用 Zustand 创建的状态管理 store
 * 用于管理物联网可视化界面编辑器的各种状态和操作
 */
import { create } from 'zustand';

// 组件默认名称同时用在画布、积木下拉框和 Python 代码中。矩形沿用旧项目的 rect 前缀。
const componentPrefixes = {
    title: 'title',
    label: 'label',
    rectangle: 'rect',
    circle: 'circle',
    line: 'line',
    triangle: 'triangle',
    image: 'image',
    text: 'text',
    button: 'button',
    switch: 'switch',
    slider: 'slider'
};

const reservedPythonNames = new Set([
    'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
    'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
    'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
    '__debug__', '__none__', 'bk', 'Background', 'Title', 'Label', 'Rectangle', 'Circle', 'Line',
    'Screen', 'Button', 'Switch', 'Slider', 'Image'
]);

function nextComponentName(prefix, usedNames) {
    let index = 0;
    while (usedNames.has(`${prefix}${index}`)) index++;
    return `${prefix}${index}`;
}

// 导入的旧画布可能包含相同的 ID。同一毫秒添加多个组件也必须得到不同的 ID，
// 否则选中、修改或删除时会同时影响多个组件。
function nextComponentId(prefix, components) {
    const base = `${prefix}_${Date.now()}`;
    const ids = new Set(components.map(component => component.id));
    return ids.has(base) ? nextComponentName(`${base}_`, ids) : base;
}

// 保留旧积木保存的合法名称。遇到空名称、Python 保留名称或重名时，使用同类型的可用名称。
// 先保护整张画布已有的合法名称，避免前面的无效名称占用后面已被积木引用的名称。
function getPythonComponents(components) {
    const supportedComponents = components.filter(component =>
        component && Object.prototype.hasOwnProperty.call(componentPrefixes, component.type));
    const isValidName = name => typeof name === 'string' &&
        /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !reservedPythonNames.has(name);
    const usedNames = new Set(supportedComponents.map(component => component.name).filter(isValidName));
    const assignedNames = new Set();

    return supportedComponents.map(component => {
        let name = component.name;
        if (!isValidName(name) || assignedNames.has(name)) {
            name = nextComponentName(componentPrefixes[component.type], usedNames);
            usedNames.add(name);
        }
        assignedNames.add(name);
        return {...component, name};
    });
}

// AI Board 的实屏像素数。画布、网格和属性面板都通过 store 读取这组尺寸。
const SCREEN_WIDTH = 240;
const SCREEN_HEIGHT = 240;

function clampPixel(value, min, max, fallback = min) {
    return Math.max(min, Math.min(max, Math.round(pythonNumber(value, fallback))));
}

// 在写入状态时统一处理边界，使预览、属性面板和 Python 使用相同的几何数据。
// 普通组件先限制尺寸，再限制左上角。旧稿中能放下的组件保留原尺寸，只在超界时移回屏幕。
function fitComponentToScreen(component) {
    if (component.type === 'title') {
        return {...component, x: 0, y: 0, w: SCREEN_WIDTH, h: clampPixel(component.h, 30, 60)};
    }

    if (component.type === 'line') {
        // 端点是从 0 开始的像素坐标，最后一列和最后一行都是 239。
        // 直线由端点决定位置，重新计算包围盒可避免编辑端点与拖动后留下旧坐标。
        const x1 = clampPixel(component.x1, 0, SCREEN_WIDTH - 1, 100);
        const y1 = clampPixel(component.y1, 0, SCREEN_HEIGHT - 1, 100);
        const x2 = clampPixel(component.x2, 0, SCREEN_WIDTH - 1);
        const y2 = clampPixel(component.y2, 0, SCREEN_HEIGHT - 1);
        return {
            ...component,
            x1, y1, x2, y2,
            x: Math.min(x1, x2),
            y: Math.min(y1, y2),
            w: Math.max(1, Math.abs(x1 - x2)),
            h: Math.max(1, Math.abs(y1 - y2))
        };
    }

    let w = clampPixel(component.w, 1, SCREEN_WIDTH, 80);
    let h = clampPixel(component.h, 1, SCREEN_HEIGHT, 40);
    if (component.type === 'circle' || component.type === 'triangle') {
        // 圆和三角形的预览盒是正方形。同步派生值，属性面板才会显示实际半径和边长。
        const savedSide = component.type === 'circle'
            ? 2 * pythonNumber(component.radius, 20)
            : pythonNumber(component.sideLength, 40);
        const side = clampPixel(component.w == null || component.h == null ? savedSide : Math.min(w, h),
            20, Math.min(SCREEN_WIDTH, SCREEN_HEIGHT));
        w = side;
        h = side;
        component = component.type === 'circle'
            ? {...component, radius: side / 2}
            : {...component, sideLength: side};
    }

    return {
        ...component,
        w,
        h,
        x: clampPixel(component.x, 0, SCREEN_WIDTH - w),
        y: clampPixel(component.y, 0, SCREEN_HEIGHT - h)
    };
}

// 创建 Zustand store
const useStore = create((set, get) => ({

    // 组件相关状态
    components: [], // 存储所有组件的数组
    selectedComponent: { id: 'screen', type: 'screen', name: '屏幕' }, // 当前选中的组件
    showGrid: false, // 是否显示网格
    screenBackgroundColor: '#000000', // 屏幕背景颜色
    canvasRevision: 0, // 确认切换模式后递增，用于忽略上一张画布尚未读完的文件。

    // 屏幕尺寸常量
    SCREEN_WIDTH,
    SCREEN_HEIGHT,

    // 辅助线相关状态
    showGuides: true, // 是否显示辅助线
    guides: [], // 辅助线数组
    activeGuide: null, // 当前活动的辅助线
    guidePosition: null, // 辅助线位置
    allGuidesFixed: false, // 是否所有辅助线都已固定

    // 添加组件方法
    addComponent: (type, props = {}) => {
        const components = get().components;

        if (type === 'title') {
            const existingTitle = components.find(comp => comp.type === 'title');
            if (existingTitle) {
                //alert('只能添加一个 Title 组件');
                return existingTitle;
            }

            const titleComponent = fitComponentToScreen({
                id: nextComponentId('title', components),
                type,
                x: 0,
                y: 0,
                w: SCREEN_WIDTH,
                h: 30,
                name: 'title0',  // 标题固定为 title0
                isStatic: true,
                index: 0,
                ...getDefaultProps(type),
                ...props
            });

            set(state => ({
                components: [...state.components, titleComponent],
                selectedComponent: titleComponent
            }));

            return titleComponent;
        }
        let newX = props.x !== undefined ? props.x : 20;
        let newY = props.y !== undefined ? props.y : 50;

        // 设置所有组件的默认大小
        const defaultSizes = {
            rectangle: { w: 40, h: 40 },
            label: { w: 80, h: 40 },
            text: { w: 80, h: 40 },
            button: { w: 80, h: 40 },
            switch: { w: 80, h: 40 },
            slider: { w: 100, h: 40 },
            circle: { w: 40, h: 40 }, // 直径40（半径20）
            triangle: { w: 40, h: 40 }, // 边长40
            image: { w: 70, h: 70 },
            line: { w: 100, h: 100 }
        };

        const defaultSize = defaultSizes[type] || { w: 80, h: 40 };
        const newW = clampPixel(props.w, 1, SCREEN_WIDTH, defaultSize.w);
        const newH = clampPixel(props.h, 1, SCREEN_HEIGHT, defaultSize.h);

        // 点击新增时沿用逐行摆放，空间不足就回到顶部的另一列。
        // 另一列按组件实际宽度向内找位置，避免旧画布的固定坐标落到右边界以外。
        if (props.x === undefined || props.y === undefined) {
            if (components.length > 0) {
                const maxY = Math.max(...components.map(comp => comp.y + comp.h));
                newY = maxY + 20;
                if (newY + newH > SCREEN_HEIGHT - 20) {
                    newY = 50;
                    newX = components.length % 2 === 0 ? 20 : SCREEN_WIDTH - newW - 20;
                }
            }
        }

        const prefix = componentPrefixes[type] || type;
        // 按实际使用的名称找可用编号。删除前面的组件后，仍保留其他组件的现有名称。
        const usedNames = new Set(getPythonComponents(components).map(component => component.name));
        const name = nextComponentName(prefix, usedNames);

        const maxIndex = components.length > 0
            ? Math.max(...components.map(comp => comp.index || 0))
            : 0;

        const component = {
            id: nextComponentId('comp', components),
            type,
            name,
            ...getDefaultProps(type),
            // 画布按 index 排列层次，固件的构造函数也读这个值。新增组件默认置于最上层。
            index: maxIndex + 1,
            x: newX,
            y: newY,
            w: newW,
            h: newH,
            ...props
        };
        if (type === 'line') {
            // 按最终落点计算默认端点。靠近右边缘落下时向左挪，让直线保持默认长度。
            const length = Math.min(newW, SCREEN_WIDTH - 1);
            const x = clampPixel(component.x, 0, SCREEN_WIDTH - 1 - length);
            const y = props.y ?? (newY + newH / 2);
            component.x1 = props.x1 ?? x + length;
            component.y1 = props.y1 ?? y;
            component.x2 = props.x2 ?? x;
            component.y2 = props.y2 ?? y;
        }
        const newComponent = fitComponentToScreen(component);

        set(state => ({
            components: [...state.components, newComponent],
            selectedComponent: newComponent
        }));

        return newComponent;
    },

    

    // 更新组件方法
    updateComponent: (id, updates) => {
        set(state => {
            let selectedComponent = state.selectedComponent;
            const updatedComponents = state.components.map(comp => {
                if (comp.id !== id) return comp;

                const newComp = {...comp, ...updates};
                if (comp.type === 'circle' && updates.radius !== undefined) {
                    const diameter = 2 * pythonNumber(updates.radius, comp.radius);
                    newComp.w = diameter;
                    newComp.h = diameter;
                } else if (comp.type === 'triangle' && updates.sideLength !== undefined) {
                    const side = pythonNumber(updates.sideLength, comp.sideLength);
                    newComp.w = side;
                    newComp.h = side;
                }

                const fitted = fitComponentToScreen(newComp);
                // 属性面板读取同一个已限制尺寸和坐标的对象，避免仍显示刚输入的超界值。
                if (selectedComponent?.id === id) selectedComponent = fitted;
                return fitted;
            });

            return {components: updatedComponents, selectedComponent};
        });
    },

    // 删除组件方法
    deleteComponent: (id) => {
        console.log('Deleting component:', id);
        set(state => ({
            components: state.components.filter(comp => comp.id !== id),
            selectedComponent: state.selectedComponent?.id === id
                ? null
                : state.selectedComponent
        }));
    },

    // 选择组件方法
    selectComponent: (id) => {
        if (id === 'screen') {
            set({
                selectedComponent: { id: 'screen', type: 'screen', name: '屏幕' }
            });
        } else {
            const component = get().components.find(comp => comp.id === id);
            set({ selectedComponent: component });
        }
    },

    // 清除所有组件方法
    clearComponents: () => {
        set({
            components: [],
            selectedComponent: { id: 'screen', type: 'screen', name: '屏幕' },
            screenBackgroundColor: '#000000'
        });
    },

    // 模式切换时重置整张画布，一次提交使 VM 直接收到空组件清单。
    // 普通的「清空组件」仍保留网格和辅助线，方便在同一设计里继续摆放。
    resetCanvas: () => {
        set(state => ({
            components: [],
            selectedComponent: { id: 'screen', type: 'screen', name: '屏幕' },
            screenBackgroundColor: '#000000',
            showGrid: false,
            showGuides: true,
            guides: [],
            activeGuide: null,
            guidePosition: null,
            allGuidesFixed: false,
            canvasRevision: state.canvasRevision + 1
        }));
    },

    // 更新屏幕背景颜色方法
    updateScreenBackgroundColor: (color) => {
        set({ screenBackgroundColor: color });
    },
    

    // 组件置顶功能
    bringToFront: (id) => {
        const components = get().components;
        const maxIndex = Math.max(...components.map(comp => comp.index || 0));

        set(state => {
            const updatedComponents = state.components.map(comp =>
                comp.id === id ? { ...comp, index: maxIndex + 1 } : comp
            );

            return {
                components: updatedComponents
            };
        });
    },

    // 组件左对齐功能
    alignComponentLeft: (id) => {
        const component = get().components.find(comp => comp.id === id);
        if (!component) return;

        if (component.type === 'title') return; // 标题组件不支持对齐

        if (component.type === 'line') {
            // 直线组件的左对齐：将整个直线向左移动，使最左边的点对齐到0
            const x1 = component.x1 || 0;
            const x2 = component.x2 || 0;
            const minX = Math.min(x1, x2);
            const offsetX = -minX; // 计算需要向左移动的距离

            // 更新直线的两个端点
            get().updateComponent(id, {
                x1: x1 + offsetX,
                x2: x2 + offsetX,
                x: Math.max(0, (component.x || 0) + offsetX) // 也更新包围盒的x坐标
            });
        } else {
            // 其他组件的左对齐（原有逻辑）
            get().updateComponent(id, { x: 0 });
        }
    },

    // 组件水平居中对齐功能
    alignComponentCenter: (id) => {
        const component = get().components.find(comp => comp.id === id);
        const SCREEN_WIDTH = get().SCREEN_WIDTH;
        if (!component) return;

        if (component.type === 'title') return;

        if (component.type === 'line') {
            // 直线组件的水平居中：让整个直线的中心点对齐屏幕水平中心
            const x1 = component.x1 || 0;
            const x2 = component.x2 || 0;
            const minX = Math.min(x1, x2);
            const maxX = Math.max(x1, x2);
            const lineCenterX = (minX + maxX) / 2;
            const targetCenterX = SCREEN_WIDTH / 2;
            const offsetX = targetCenterX - lineCenterX;

            get().updateComponent(id, {
                x1: x1 + offsetX,
                x2: x2 + offsetX,
                x: Math.max(0, (component.x || 0) + offsetX)
            });
        } else {
            // 其他组件的水平居中（原有逻辑）
            const centerX = Math.round((SCREEN_WIDTH - component.w) / 2);
            get().updateComponent(id, { x: Math.max(0, centerX) });
        }
    },

    // 组件右对齐功能
    alignComponentRight: (id) => {
        const component = get().components.find(comp => comp.id === id);
        const SCREEN_WIDTH = get().SCREEN_WIDTH;
        if (!component) return;

        if (component.type === 'title') return;

        if (component.type === 'line') {
            // 直线右对齐到最后一列像素。
            const x1 = component.x1 || 0;
            const x2 = component.x2 || 0;
            const maxX = Math.max(x1, x2);
            const offsetX = SCREEN_WIDTH - 1 - maxX;

            get().updateComponent(id, {
                x1: x1 + offsetX,
                x2: x2 + offsetX,
                x: Math.max(0, (component.x || 0) + offsetX)
            });
        } else {
            // 其他组件的右对齐（原有逻辑）
            const rightX = SCREEN_WIDTH - component.w;
            get().updateComponent(id, { x: Math.max(0, rightX) });
        }
    },

    // 组件顶部对齐功能
    alignComponentTop: (id) => {
        const component = get().components.find(comp => comp.id === id);
        if (!component) return;

        if (component.type === 'title') return;

        if (component.type === 'line') {
            // 直线组件的上对齐：将整个直线向上移动，使最上边的点对齐到0
            const y1 = component.y1 || 0;
            const y2 = component.y2 || 0;
            const minY = Math.min(y1, y2);
            const offsetY = -minY;

            get().updateComponent(id, {
                y1: y1 + offsetY,
                y2: y2 + offsetY,
                y: Math.max(0, (component.y || 0) + offsetY)
            });
        } else {
            // 其他组件的上对齐（原有逻辑）
            get().updateComponent(id, { y: 0 });
        }
    },

    // 组件垂直居中对齐功能
    alignComponentMiddle: (id) => {
        const component = get().components.find(comp => comp.id === id);
        const SCREEN_HEIGHT = get().SCREEN_HEIGHT;
        if (!component) return;

        if (component.type === 'title') return;

        if (component.type === 'line') {
            // 直线组件的垂直居中：让整个直线的中心点对齐屏幕垂直中心
            const y1 = component.y1 || 0;
            const y2 = component.y2 || 0;
            const minY = Math.min(y1, y2);
            const maxY = Math.max(y1, y2);
            const lineCenterY = (minY + maxY) / 2;
            const targetCenterY = SCREEN_HEIGHT / 2;
            const offsetY = targetCenterY - lineCenterY;

            get().updateComponent(id, {
                y1: y1 + offsetY,
                y2: y2 + offsetY,
                y: Math.max(0, (component.y || 0) + offsetY)
            });
        } else {
            // 其他组件的垂直居中（原有逻辑）
            const componentHeight = Math.min(component.h, SCREEN_HEIGHT);
            const middleY = Math.max(0, Math.round((SCREEN_HEIGHT - componentHeight) / 2));
            get().updateComponent(id, { y: middleY });
        }
    },

    // 组件底部对齐功能
    alignComponentBottom: (id) => {
        const component = get().components.find(comp => comp.id === id);
        const SCREEN_HEIGHT = get().SCREEN_HEIGHT;
        if (!component) return;

        if (component.type === 'title') return;

        if (component.type === 'line') {
            // 直线组件的下对齐：将整个直线向下移动，使最下边的点对齐到屏幕高度
            const y1 = component.y1 || 0;
            const y2 = component.y2 || 0;
            const maxY = Math.max(y1, y2);
            const offsetY = SCREEN_HEIGHT - 1 - maxY;

            get().updateComponent(id, {
                y1: y1 + offsetY,
                y2: y2 + offsetY,
                y: Math.max(0, (component.y || 0) + offsetY)
            });
        } else {
            // 其他组件的下对齐（原有逻辑）
            const componentHeight = Math.min(component.h, SCREEN_HEIGHT);
            const bottomY = Math.max(0, SCREEN_HEIGHT - componentHeight);
            get().updateComponent(id, { y: bottomY });
        }
    },

    // 辅助线相关方法
    toggleGuides: () => {  // 切换辅助线显示/隐藏
        set(state => ({ showGuides: !state.showGuides }));
    },

    // 添加新的辅助线
    addGuide: (type) => {
        const SCREEN_WIDTH = get().SCREEN_WIDTH;  // 获取屏幕宽度
        const SCREEN_HEIGHT = get().SCREEN_HEIGHT;  // 获取屏幕高度

        // 创建新辅助线对象
        const newGuide = {
            id: `guide_${Date.now()}`,  // 使用时间戳生成唯一ID
            type,  // 辅助线类型
            position: type === 'vertical' ? SCREEN_WIDTH / 2 : SCREEN_HEIGHT / 2,  // 默认位置在屏幕中间
            fixed: false  // 是否固定
        };

        // 更新状态，添加新辅助线并设置为活动状态
        set(state => ({
            guides: [...state.guides, newGuide],  // 添加新辅助线
            activeGuide: newGuide.id,  // 设置为新添加的辅助线为活动状态
            guidePosition: {  // 更新辅助线位置信息
                x: type === 'vertical' ? newGuide.position : null,
                y: type === 'horizontal' ? newGuide.position : null
            }
        }));
    },

    // 移除指定ID的辅助线
    removeGuide: (id) => {
        set(state => ({
            guides: state.guides.filter(guide => guide.id !== id),  // 过滤掉指定ID的辅助线
            activeGuide: state.activeGuide === id ? null : state.activeGuide,  // 如果移除的是活动辅助线，清空活动状态
            guidePosition: state.activeGuide === id ? null : state.guidePosition  // 如果移除的是活动辅助线，清空位置信息
        }));
    },

    // 移除所有辅助线
    removeAllGuides: () => {
        set({
            guides: [],  // 清空辅助线数组
            allGuidesFixed: false,  // 重置所有辅助线固定状态
            activeGuide: null,  // 清空活动辅助线
            guidePosition: null  // 清空辅助线位置信息
        });
    },

    // 更新指定辅助线的位置
    updateGuidePosition: (id, position) => {
        const guide = get().guides.find(g => g.id === id);  // 查找指定ID的辅助线
        // 如果辅助线不存在或所有辅助线已固定/当前辅助线已固定，则不更新
        if (guide && (get().allGuidesFixed || guide.fixed)) return;

        const SCREEN_WIDTH = get().SCREEN_WIDTH;  // 获取屏幕宽度
        const SCREEN_HEIGHT = get().SCREEN_HEIGHT;  // 获取屏幕高度

        // 根据辅助线类型限制位置范围
        // 辅助线也占一个像素，最后一个可见位置是屏幕尺寸减一。
        const clampedPosition = clampPixel(position, 0, (guide.type === 'vertical' ? SCREEN_WIDTH : SCREEN_HEIGHT) - 1);

        set(state => {
            // 更新辅助线位置
            const updatedGuides = state.guides.map(guide =>
                guide.id === id ? { ...guide, position: clampedPosition } : guide
            );

            // 如果当前移动的是活动辅助线，更新 guidePosition
            let newGuidePosition = state.guidePosition;
            if (state.activeGuide === id) {
                newGuidePosition = guide.type === 'vertical'
                    ? { x: clampedPosition, y: state.guidePosition?.y || null }
                    : { x: state.guidePosition?.x || null, y: clampedPosition };
            }

            return {
                guides: updatedGuides,
                guidePosition: newGuidePosition
            };
        });
    },

    // 切换所有辅助线的固定状态
    toggleFixAllGuides: () => {
        set(state => {
            // 创建新的固定状态，取反当前状态
            const newFixedState = !state.allGuidesFixed;
            // 更新所有辅助线的固定状态
            const updatedGuides = state.guides.map(guide => ({
                ...guide,
                fixed: newFixedState
            }));

            let newActiveGuide = state.activeGuide;
            let newGuidePosition = state.guidePosition;
            // 如果设置为固定状态且当前有激活的辅助线，则清除激活状态
            if (newFixedState && state.activeGuide) {
                newActiveGuide = null;
                newGuidePosition = null;
            }

            // 返回更新后的状态
            return {
                guides: updatedGuides,
                allGuidesFixed: newFixedState,
                activeGuide: newActiveGuide,
                guidePosition: newGuidePosition
            };
        });
    },

    // 切换单个辅助线的固定状态
    toggleFixGuide: (id) => {
        set(state => {
            // 更新指定ID的引导线的固定状态
            const updatedGuides = state.guides.map(guide =>
                guide.id === id ? { ...guide, fixed: !guide.fixed } : guide
            );

            let newActiveGuide = state.activeGuide;
            let newGuidePosition = state.guidePosition;
            // 如果切换的是当前激活的辅助线，则清除激活状态
            if (id === state.activeGuide) {
                newActiveGuide = null;
                newGuidePosition = null;
            }

            // 检查是否所有辅助线都已固定
            const allFixed = updatedGuides.length > 0 && updatedGuides.every(guide => guide.fixed);

            // 返回更新后的状态
            return {
                guides: updatedGuides,
                allGuidesFixed: allFixed,
                activeGuide: newActiveGuide,
                guidePosition: newGuidePosition
            };
        });
    },

    // 设置激活辅助线
    setActiveGuide: (id) => {
        const guide = get().guides.find(g => g.id === id);
        // 如果辅助线存在且已被固定，或者所有辅助线都已固定，则返回
        if (guide && (get().allGuidesFixed || guide.fixed)) return;

        set({
            activeGuide: id,
            // 根据辅助线类型设置位置
            guidePosition: guide ? {
                x: guide.type === 'vertical' ? guide.position : null,
                y: guide.type === 'horizontal' ? guide.position : null
            } : null
        });
    },

    // 清除辅助线
    clearActiveGuide: () => {
        set({
            activeGuide: null,
            guidePosition: null
        });
    },

    // 切换网格显示状态
    toggleGrid: () => {
        set(state => ({ showGrid: !state.showGrid }));
    },

    // 获取用于保存的状态
    getStateForSave: () => {
        const state = get();
        const projectData = {
            components: state.components,
            screenBackgroundColor: state.screenBackgroundColor,
            showGrid: state.showGrid,
            showGuides: state.showGuides,
            guides: state.guides,
            allGuidesFixed: state.allGuidesFixed,
        };
        const dataStr = JSON.stringify(projectData, null, 2);
        // const dataBlob = new Blob([dataStr], { type: 'application/json' });

        return dataStr
    },

    // 打开文件时整份替换画布，VM 端直接收到新清单，避免先清空再逐个注册。
    loadSavedState: (savedState) => {
        try {
            // 兼容按 320×240 保存的画布。仅在载入内存时限制超界位置和尺寸。
            const components = Array.isArray(savedState.components)
                ? savedState.components.filter(component => component && component.id).map(fitComponentToScreen)
                : [];
            const guides = Array.isArray(savedState.guides) ? savedState.guides.filter(Boolean).map(guide => ({
                ...guide,
                position: clampPixel(guide.position, 0,
                    guide.type === 'vertical' ? SCREEN_WIDTH - 1 : SCREEN_HEIGHT - 1)
            })) : [];

            set({
                components,
                screenBackgroundColor: savedState.screenBackgroundColor || '#000000',
                showGrid: savedState.showGrid !== undefined ? savedState.showGrid : true,
                showGuides: savedState.showGuides !== undefined ? savedState.showGuides : false,
                guides,
                allGuidesFixed: savedState.allGuidesFixed !== undefined ? savedState.allGuidesFixed : false,
                selectedComponent: { id: 'screen', type: 'screen', name: '屏幕' },
                activeGuide: null,
                guidePosition: null
            });

            console.log('状态加载成功:', savedState);
        } catch (error) {
            get().clearComponents()
            console.error('加载状态时出错:', error);
            alert('加载文件时发生错误，请查看控制台获取详细信息。');
        }
    },

    // VM 的组件下拉框和初始化代码使用同一套名称，旧项目中的非法名称也能生成有效 Python。
    getPythonComponents: () => getPythonComponents(get().components),

    // 只生成画布初始化语句。由积木的生成器把这一段放到调用各组件方法的代码之前。
    generatePythonCode: () => {
        const {screenBackgroundColor} = get();
        const lines = [`bk = Background(${pythonColor(screenBackgroundColor)})`];
        for (const component of get().getPythonComponents()) {
            lines.push(`${component.name} = ${getComponentPythonCode(component)}`);
        }
        return `${lines.join('\n')}\n`;
    }
}));

// 画布中的数值字段可能来自历史 JSON 文件；只把有限数字输出成 Python 字面量。
// 0 是有效的坐标、层级和滑块值，必须与缺少属性区分。
function pythonNumber(value, fallback) {
    if (typeof value === 'string' && value.trim()) value = Number(value);
    return Number.isFinite(value) ? value : fallback;
}

// Python 和 JSON 对双引号、反斜杠和常见控制字符使用相同的转义规则。
// 文本和图片路径都当作字符串字面量，换行也留在该构造语句中。
function pythonString(value, fallback = '') {
    return JSON.stringify(String(value ?? fallback));
}

// 固件接收整数颜色值。沿用透明色在旧代码中映射为黑色的约定。
function pythonColor(value) {
    const color = typeof value === 'string' ? value.trim() : '';
    if (/^#[0-9a-f]{3}$/i.test(color)) {
        return `0x${color.slice(1).replace(/./g, digit => digit + digit)}`;
    }
    if (/^#[0-9a-f]{6}$/i.test(color)) return `0x${color.slice(1)}`;
    if (/^0x[0-9a-f]{1,6}$/i.test(color)) return color;
    if (Number.isInteger(value) && value >= 0 && value <= 0xffffff) return String(value);
    return '0x000000';
}

// 固件构造函数的名称、参数和颜色表示沿用原 UI Editor 的实现。
function getComponentPythonCode(component) {
    const x = pythonNumber(component.x, 0);
    const y = pythonNumber(component.y, 0);
    const width = pythonNumber(component.w, 100);
    const height = pythonNumber(component.h, 50);
    const index = pythonNumber(component.index, 0);
    const position = `x=${x}, y=${y}`;
    const geometry = `${position}, w=${width}, h=${height}, index=${index}`;
    const color = key => pythonColor(component[`${key}Transparent`] ? undefined : component[key]);
    const transparent = key => component[`${key}Transparent`] ? 'True' : 'False';
    const text = (fallback, size) => `text=${pythonString(component.text, fallback)}, ` +
        `text_size=${pythonNumber(component.fontSize, size)}`;
    const background = `bkg_color=${color('backgroundColor')}`;
    const textColor = `text_color=${color('color')}`;
    const border = `border_width=2, border_color=${color('borderColor')}`;

    switch (component.type) {
    case 'title':
        return `Title(index=${index}, ${background}, ${textColor}, ${text('标题', 18)})`;
    case 'label':
        return `Label(${geometry}, ${background}, ${textColor}, ${text('标签', 12)})`;
    case 'rectangle':
        return `Rectangle(${geometry}, ${background}, ${border})`;
    case 'circle':
        return `Circle(${position}, r=${Math.min(width, height) / 2}, index=${index}, ${background}, ${border})`;
    case 'line': {
        const x1 = pythonNumber(component.x1, 0);
        const y1 = pythonNumber(component.y1, 0);
        const x2 = pythonNumber(component.x2, 100);
        const y2 = pythonNumber(component.y2, 0);
        return `Line(x1=${x1}, y1=${y1}, x2=${x2}, y2=${y2}, width=${pythonNumber(component.strokeWidth, 2)}, ` +
            `color=${color('strokeColor')}, index=${index})`;
    }
    case 'triangle': {
        const points = ['point1X', 'point1Y', 'point2X', 'point2Y', 'point3X', 'point3Y'];
        const defaults = [50, 10, 90, 90, 10, 90];
        const coordinates = points.map((key, i) => pythonNumber(component[key], defaults[i])).join(', ');
        const fillKey = component.fillColor == null ? 'backgroundColor' : 'fillColor';
        return `Screen.Triangle(${x}, ${y}, ${width}, ${height}, ${index}, ${coordinates}, ${color(fillKey)}, ` +
            `${transparent(fillKey)}, ${pythonNumber(component.borderWidth, 2)}, ${color('borderColor')}, ` +
            `${transparent('borderColor')})`;
    }
    case 'text':
        return `Screen.Text(${x}, ${y}, ${width}, ${height}, ${index}, ${color('backgroundColor')}, ` +
            `${transparent('backgroundColor')}, ${color('color')}, ${transparent('color')}, ` +
            `${pythonString(component.text, '文本')}, ${pythonNumber(component.fontSize, 12)})`;
    case 'button':
        return `Button(${geometry}, ${background}, ${textColor}, ${text('按钮', 14)})`;
    case 'switch':
        return `Switch(${geometry}, bg_c=${color('backgroundColor')}, bg_c_checked=${color('onColor')})`;
    case 'slider':
        return `Slider(${geometry}, min_value=${pythonNumber(component.min, 0)}, ` +
            `max_value=${pythonNumber(component.max, 100)}, value=${pythonNumber(component.value, 50)}, ` +
            `color=${color('fillColor')})`;
    case 'image': {
        const source = component.src ? `img_src=${pythonString(component.src)}, ` : '';
        return `Image(${source}${position}, index=${index})`;
    }
    }
}

//默认值
const getDefaultProps = (type) => {
    const defaults = {
        title: {
            text: 'title',
            fontSize: 18,
            color: '#000000',
            backgroundColor: '#ffffff',
            colorTransparent: false,
            backgroundColorTransparent: false,
            fontWeight: 'bold',
            textAlign: 'center',
            index: 0
        },
        label: {
            text: 'label',
            fontSize: 12,
            color: '#000000',
            backgroundColor: '#ffffff',
            colorTransparent: false,
            backgroundColorTransparent: false,
            fontWeight: 'normal',
            index: 0
        },
        rectangle: {
            backgroundColor: '#fcc507',
            borderColor: '#ef8c26',
            backgroundColorTransparent: false,
            borderColorTransparent: false,
            index: 0
        },
        circle: {
            radius: 20,
            backgroundColor: '#d607fc',
            borderColor: '#990fc5',
            backgroundColorTransparent: false,
            borderColorTransparent: false,
            index: 0,
            w: 40,
            h: 40
        },
        line: {
            x1: 100,
            y1: 100,
            x2: 0,
            y2: 0,
            strokeColor: '#ffffff',
            strokeWidth: 2,
            strokeColorTransparent: false,
            index: 0,
            w: 100,
            h: 100
        },
        triangle: {
            sideLength: 80,
            point1X: 50,
            point1Y: 10,
            point2X: 90,
            point2Y: 90,
            point3X: 10,
            point3Y: 90,
            fillColor: '#9b59b6',
            borderColor: '#8e44ad',
            borderWidth: 0,
            backgroundColor: '#9b59b6',
            backgroundColorTransparent: false,
            borderColorTransparent: false,
            index: 0,
            w: 80,
            h: 80
        },
        image: {
            src: '',
            index: 0
        },
        text: {
            text: 'text',
            fontSize: 12,
            color: '#ffffff',
            backgroundColor: '#000000',
            colorTransparent: false,
            backgroundColorTransparent: false,
            fontWeight: 'normal',
            index: 0
        },
        button: {
            text: 'button',
            fontSize: 12,
            color: '#ffffff',
            backgroundColor: '#27ae60',
            colorTransparent: false,
            backgroundColorTransparent: false,
            pressed: false,
            index: 0
        },
        switch: {
            text: 'switch',
            fontSize: 12,
            color: '#ffffff',
            backgroundColor: '#95a5a6',
            onColor: '#27ae60',
            colorTransparent: false,
            backgroundColorTransparent: false,
            onColorTransparent: false,
            value: false,
            index: 0
        },
        slider: {
            min: 0,
            max: 100,
            value: 50,
            fillColor: '#ff0000',
            fillColorTransparent: false,
            index: 0
        }
    };

    return defaults[type] || {};
};

export default useStore;

window.UIStore = useStore;
