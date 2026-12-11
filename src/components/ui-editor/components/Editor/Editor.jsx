import React, { useCallback, useState, useEffect, useRef } from 'react';
import { Responsive, WidthProvider } from 'react-grid-layout';
import useStore from '../../stores/useStore.js';
import ComponentRenderer from './ComponentRenderer.jsx';
import AddedComponentsList from '../ComponentPanel/AddedComponentsList.jsx';
import styles from './Editor.css';

import gridIcon from '../../assets/icons/grid.svg';
import clearIcon from '../../assets/icons/clear.svg';
import alignLeftIcon from '../../assets/icons/align-left.svg';
import alignCenterIcon from '../../assets/icons/align-center.svg';
import alignRightIcon from '../../assets/icons/align-right.svg';
import alignTopIcon from '../../assets/icons/align-top.svg';
import alignMiddleIcon from '../../assets/icons/align-middle.svg';
import alignBottomIcon from '../../assets/icons/align-bottom.svg';
import guideHorizontalIcon from '../../assets/icons/guide-horizontal.svg';
import guideVerticalIcon from '../../assets/icons/guide-vertical.svg';
import lockIcon from '../../assets/icons/lock.svg';
import unlockIcon from '../../assets/icons/unlock.svg';
import deleteGuideIcon from '../../assets/icons/delete-guide.svg';
import runButton from '../../assets/icons/run.svg';

import {FormattedMessage, injectIntl} from 'react-intl';

const ResponsiveGridLayout = WidthProvider(Responsive);

const Editor = ({intl}) => {
    const {
        components,
        selectedComponent,
        showGrid,
        screenBackgroundColor,
        addComponent,
        updateComponent,
        selectComponent,
        clearComponents,
        alignComponentLeft,
        alignComponentCenter,
        alignComponentRight,
        alignComponentTop,
        alignComponentMiddle,
        alignComponentBottom,
        showGuides,
        guides,
        activeGuide,
        guidePosition,
        allGuidesFixed,
        toggleGuides,
        addGuide,
        removeGuide,
        removeAllGuides,
        updateGuidePosition,
        toggleFixAllGuides,
        toggleFixGuide,
        setActiveGuide,
        clearActiveGuide,
        getStateForSave,
        loadSavedState,
        SCREEN_WIDTH,
        SCREEN_HEIGHT
    } = useStore();

    const GRID_COLS = SCREEN_WIDTH;
    const GRID_ROWS = SCREEN_HEIGHT;

    const [guideDropdownOpen, setGuideDropdownOpen] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const dragStartPosRef = useRef({ x: 0, y: 0 });
    const fileInputRef = useRef(null);
    const phoneScreenRef = useRef(null);

    const handleDrop = useCallback((layout, layoutItem, _event) => {
        const type = _event.dataTransfer.getData('componentType');
        if (!type || !layoutItem) return;

        // 网格返回的是拖放占位块的坐标。交给 store 按实际组件尺寸修正，确保右下角也放得下。
        const dropProps = {x: layoutItem.x, y: layoutItem.y};
        if (type === 'triangle') Object.assign(dropProps, {w: 80, h: 80});
        addComponent(type, dropProps);
    }, [addComponent]);

    const onDragStart = useCallback((layout, oldItem) => {
        setIsDragging(true);
        dragStartPosRef.current = { x: oldItem.x, y: oldItem.y };
    }, []);

    const onDragStop = useCallback((layout, oldItem, newItem) => {
        const component = components.find(comp => comp.id === newItem.i);

        if (component && component.type === 'title') {
            updateComponent(component.id, {
                x: dragStartPosRef.current.x,
                y: dragStartPosRef.current.y
            });
            setIsDragging(false);
            return;
        }

        const moved = oldItem.x !== newItem.x || oldItem.y !== newItem.y;

        if (!moved) {
            selectComponent(newItem.i);
            setIsDragging(false);
            return;
        }

        if (component && component.type === 'line') {
            const dx = newItem.x - oldItem.x;
            const dy = newItem.y - oldItem.y;

            updateComponent(component.id, {
                x: newItem.x,
                y: newItem.y,
                x1: component.x1 + dx,
                y1: component.y1 + dy,
                x2: component.x2 + dx,
                y2: component.y2 + dy
            });
        } else {
            updateComponent(newItem.i, {
                x: newItem.x,
                y: newItem.y
            });
        }
        setIsDragging(false);
    }, [updateComponent, selectComponent, components]);

    const onResize = useCallback((layout, oldItem, newItem) => {
        const component = components.find(comp => comp.id === newItem.i);

        if (component && component.type === 'circle') {
            const side = Math.min(newItem.w, newItem.h);
            updateComponent(newItem.i, {
                w: side,
                h: side,
                radius: side / 2
            });
            return {
                ...newItem,
                w: side,
                h: side
            };
        }
        if (component && component.type === 'triangle') {
            const side = Math.min(newItem.w, newItem.h);
            updateComponent(newItem.i, {
                w: side,
                h: side,
                sideLength: side
            });
            return {
                ...newItem,
                w: side,
                h: side
            };
        }
        if (component && component.type === 'line') {
            const dw = newItem.w - oldItem.w;
            const dh = newItem.h - oldItem.h;
            updateComponent(newItem.i, {
                w: newItem.w,
                h: newItem.h,
                x1: (component.x1 || 100) + dw,
                y1: (component.y1 || 100) + dh
            });
        }

        const moved = oldItem.w !== newItem.w || oldItem.h !== newItem.h;
        if (moved && component && component.type !== 'title' && component.type !== 'line') {
            updateComponent(newItem.i, {
                w: newItem.w,
                h: newItem.h
            });
        }

        return newItem;
    }, [updateComponent, components]);

    const onResizeStop = useCallback((layout, oldItem, newItem) => {
        const component = components.find(comp => comp.id === newItem.i);
        if (component && component.type === 'title') {
            return;
        }

        let newW = newItem.w;
        let newH = newItem.h;

        if (component && component.type === 'circle') {
            const side = Math.min(newW, newH);
            newW = side;
            newH = side;
            updateComponent(newItem.i, {
                w: newW,
                h: newH,
                radius: side / 2
            });
        }
        else if (component && component.type === 'line') {
            const dw = newW - (component.w || 100);
            const dh = newH - (component.h || 100);
            updateComponent(newItem.i, {
                w: newW,
                h: newH,
                x1: (component.x1 || 100) + dw,
                y1: (component.y1 || 100) + dh
            });
        }
        else if (component && component.type !== 'title') {
            updateComponent(newItem.i, {
                w: newW,
                h: newH
            });
        }
        else if (component && component.type === 'triangle') {
            const side = Math.min(newW, newH);
            updateComponent(newItem.i, {
                w: side,
                h: side,
                sideLength: side
            });
        }
    }, [updateComponent, components]);

    const getLineGridLayout = (component) => {
        if (!component || component.type !== 'line') {
            return component;
        }

        const {x1, y1, x2, y2} = component;
        // 命中区域包括描边，并限制在画布以内。SVG 用同一个矩形，贴边时端点也能对到正确像素。
        const padding = Math.max(1, (component.strokeWidth || 2) / 2);
        const x = Math.max(0, Math.floor(Math.min(x1, x2) - padding));
        const y = Math.max(0, Math.floor(Math.min(y1, y2) - padding));
        const right = Math.min(SCREEN_WIDTH, Math.ceil(Math.max(x1, x2) + padding));
        const bottom = Math.min(SCREEN_HEIGHT, Math.ceil(Math.max(y1, y2) + padding));

        return {
            ...component,
            x,
            y,
            w: right - x,
            h: bottom - y
        };
    };

    const handleComponentClick = (e, componentId) => {
        e.stopPropagation();
        selectComponent(componentId);
    };

    const handleEditorClick = (e) => {
        if (e.target === e.currentTarget ||
            e.target === phoneScreenRef.current ||
            e.target.classList.contains(styles.phoneContainer) ||
            e.target.classList.contains('layout')) {
            selectComponent('screen');
        }
    };

    const handleScreenClick = (e) => {
        e.stopPropagation();
        selectComponent('screen');
    };

    const handleClear = () => {
        //弹出是否丢弃项目内容的确认逻辑
        const result =  window.confirm(intl.formatMessage({
            id: `uieditor.delete.allConfirm`,
            defaultMessage: 'Confirm delete all component?'
        }))
               
        if (result) {
            clearComponents();
        }
    };

    const handleAlignLeft = () => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            alignComponentLeft(selectedComponent.id);
        }
    };

    const handleAlignCenter = () => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            alignComponentCenter(selectedComponent.id);
        }
    };

    const handleAlignRight = () => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            alignComponentRight(selectedComponent.id);
        }
    };

    const handleAlignTop = () => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            alignComponentTop(selectedComponent.id);
        }
    };

    const handleAlignMiddle = () => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            alignComponentMiddle(selectedComponent.id);
        }
    };

    const handleAlignBottom = () => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            alignComponentBottom(selectedComponent.id);
        }
    };

    const handleToggleGuides = () => {
        toggleGuides();
        setGuideDropdownOpen(false);
    };

    const handleAddVerticalGuide = () => {
        addGuide('vertical');
        setGuideDropdownOpen(false);
    };

    const handleAddHorizontalGuide = () => {
        addGuide('horizontal');
        setGuideDropdownOpen(false);
    };

    const handleRemoveAllGuides = () => {
        if (guides.length > 0 && window.confirm('确定要删除所有辅助线吗？')) {
            removeAllGuides();
        }
        setGuideDropdownOpen(false);
    };

    const handleToggleFixAllGuides = () => {
        toggleFixAllGuides();
        setGuideDropdownOpen(false);
    };

    const handleToggleFixGuide = (guideId, e) => {
        e.stopPropagation();
        toggleFixGuide(guideId);
    };

    const handleGuideMouseDown = (e, guide) => {
        e.stopPropagation();
        if (allGuidesFixed || guide.fixed) return;
        setActiveGuide(guide.id);
    };

    const handlePhoneScreenMouseMove = (e) => {
        if (!activeGuide || !showGuides) return;

        const phoneScreen = e.currentTarget;
        const rect = phoneScreen.getBoundingClientRect();

        const guide = guides.find(g => g.id === activeGuide);
        if (!guide || allGuidesFixed || guide.fixed) return;

        if (guide.type === 'vertical') {
            const x = (e.clientX - rect.left) / rect.width * SCREEN_WIDTH;
            updateGuidePosition(activeGuide, x);
        } else {
            const y = (e.clientY - rect.top) / rect.height * SCREEN_HEIGHT;
            updateGuidePosition(activeGuide, y);
        }
    };

    const handlePhoneScreenMouseUp = () => {
        if (activeGuide) {
            clearActiveGuide();
        }
    };

    const getGuideDisplayText = (guide) => {
        return guide.type === 'vertical'
            ? `X: ${Math.round(guide.position)}px`
            : `Y: ${Math.round(guide.position)}px`;
    };

    const handleFileSelect = (event) => {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        const canvasRevision = useStore.getState().canvasRevision;
        reader.onload = (e) => {
            // 如果读取期间切换了模式，丢弃旧结果，防止已清空的画布被重新填入组件。
            if (useStore.getState().canvasRevision !== canvasRevision) return;
            try {
                const content = e.target.result;
                const saveData = JSON.parse(content);

                if (!saveData.version || saveData.version !== '1.0') {
                    alert('文件版本不兼容，请使用最新版本保存的文件。');
                    return;
                }

                if (useStore.getState().components.length > 0) {
                    const confirmOverwrite = window.confirm(
                        '打开文件将会覆盖当前的所有组件，是否继续？'
                    );
                    if (!confirmOverwrite) {
                        return;
                    }
                }

                loadSavedState(saveData);
                alert('文件加载成功！');
            } catch (error) {
                console.error('文件解析失败:', error);
                alert('文件格式错误，无法加载。请确保选择的是有效的保存文件。');
            }
        };

        reader.readAsText(file);
        event.target.value = '';
    };

    const validComponents = Array.isArray(components) ? components.filter(comp => comp && comp.id) : [];
    const gridComponents = validComponents.map(getLineGridLayout);

    return (
        <div className={styles.editor}>
            <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept=".json"
                onChange={handleFileSelect}
            />

            <div className={styles.editorLeftPanel}>
                <AddedComponentsList />
            </div>

            <div className={styles.editorRightPanel}>
                <div
                    className={styles.editorContent}
                    onClick={handleEditorClick}
                >
                    <div className={styles.phoneContainer}>
                        <div
                            ref={phoneScreenRef}
                            className={`${styles.phoneScreen} ${showGrid ? styles.showGrid : ''} ${selectedComponent?.id === 'screen' ? styles.selected : ''}`}
                            style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT, backgroundColor: screenBackgroundColor }}
                            onClick={handleScreenClick}
                            onMouseMove={handlePhoneScreenMouseMove}
                            onMouseUp={handlePhoneScreenMouseUp}
                            onMouseLeave={handlePhoneScreenMouseUp}
                        >
                            {guidePosition && (guidePosition.x !== null || guidePosition.y !== null) && (
                                <div className={styles.guidePositionDisplay}>
                                    {guidePosition.x !== null && `X: ${Math.round(guidePosition.x)}px`}
                                    {guidePosition.x !== null && guidePosition.y !== null && ' | '}
                                    {guidePosition.y !== null && `Y: ${Math.round(guidePosition.y)}px`}
                                </div>
                            )}

                            {showGuides && guides.map(guide => (
                                <div
                                    key={guide.id}
                                    className={`${styles.guide} ${styles[guide.type]} ${activeGuide === guide.id ? styles.active : ''} ${guide.fixed ? styles.fixed : ''}`}
                                    style={{
                                        [guide.type === 'vertical' ? 'left' : 'top']: `${(guide.position / (guide.type === 'vertical' ? SCREEN_WIDTH : SCREEN_HEIGHT)) * 100}%`
                                    }}
                                    onMouseDown={(e) => handleGuideMouseDown(e, guide)}
                                    onDoubleClick={() => removeGuide(guide.id)}
                                    title={`${getGuideDisplayText(guide)} - ${guide.fixed ? 'Fixed' : 'Movable'} - Double-click to delete, right-click for menu`}
                                    onContextMenu={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleToggleFixGuide(guide.id, e);
                                    }}
                                >
                                    <div className={styles.guideLabel}>
                                        {getGuideDisplayText(guide)}
                                        {guide.fixed && ' 🔒'}
                                    </div>
                                </div>
                            ))}

                            <ResponsiveGridLayout
                                className="layout"
                                layouts={{
                                    lg: gridComponents.map(gridItem => {
                                        const minSide = ['circle', 'triangle'].includes(gridItem.type) ? 20 : 1;
                                        return {
                                            i: gridItem.id,
                                            x: gridItem.x,
                                            y: gridItem.y,
                                            w: gridItem.w,
                                            h: gridItem.h,
                                            isDraggable: gridItem.type !== 'title',
                                            isResizable: !['title', 'line', 'image'].includes(gridItem.type),
                                            minW: gridItem.type === 'title' ? SCREEN_WIDTH : minSide,
                                            minH: gridItem.type === 'title' ? 30 : minSide,
                                            maxW: SCREEN_WIDTH,
                                            maxH: gridItem.type === 'title' ? 60 : SCREEN_HEIGHT,
                                        };
                                    })
                                }}
                                // 画布固定等比例显示，每个网格单位对应设备屏幕上的一个像素。
                                breakpoints={{ lg: 0 }}
                                cols={{ lg: GRID_COLS }}
                                maxRows={GRID_ROWS}
                                rowHeight={1}
                                onDrop={handleDrop}
                                onDragStart={onDragStart}
                                onDragStop={onDragStop}
                                onResize={onResize}
                                onResizeStop={onResizeStop}
                                preventCollision={false}
                                compactType={null}
                                verticalCompact={false}
                                allowOverlap={true}
                                isDroppable={true}
                                isResizable={true}
                                isDraggable={true}
                                margin={[0, 0]}
                                containerPadding={[0, 0]}
                                useCSSTransforms={true}
                                draggableHandle=".grid-item"
                            >
                                {gridComponents.map(component => (
                                    <div
                                        key={component.id}
                                        className={`${styles.gridItem} ${component.type === 'title' ? styles.titleStatic : ''} ${component.type === 'circle' ? styles.circleConstraint : ''} ${component.type === 'line' ? styles.lineComponent : ''} ${selectedComponent?.id === component.id ? styles.selected : ''}`}
                                        onClick={(e) => handleComponentClick(e, component.id)}
                                        style={{
                                            zIndex: component.index || 0
                                        }}
                                    >
                                        <ComponentRenderer component={component} />
                                    </div>
                                ))}
                            </ResponsiveGridLayout>
                        </div>
                    </div>
                </div>

                <div className={styles.editorToolbar1}>
                    <div className={styles.runBox}>
                        {/* AI Board 的设计稿运行协议接入前，保留原按钮位置并禁用设备操作。 */}
                        <button
                            type="button"
                            className={styles.toolbarBtn1}
                            disabled
                        >
                            <img src={runButton} alt="Run" className={styles.runButton1} />
                        </button>
                    </div>

                    <div className={styles.editorToolbar}>
                        <div className={styles.alignmentButtons}>
                            <button
                                onClick={handleAlignBottom}
                                disabled={!selectedComponent || selectedComponent.id === 'screen' || selectedComponent.type === 'title'}
                                // title="Align Bottom"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={alignBottomIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                            <button
                                onClick={handleAlignMiddle}
                                disabled={!selectedComponent || selectedComponent.id === 'screen' || selectedComponent.type === 'title'}
                                // title="Align Middle"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={alignMiddleIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                            <button
                                onClick={handleAlignTop}
                                disabled={!selectedComponent || selectedComponent.id === 'screen' || selectedComponent.type === 'title'}
                                // title="Align Top"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={alignTopIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                            <button
                                onClick={handleAlignLeft}
                                disabled={!selectedComponent || selectedComponent.id === 'screen' || selectedComponent.type === 'title'}
                                // title="Align Left"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={alignLeftIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                            <button
                                onClick={handleAlignRight}
                                disabled={!selectedComponent || selectedComponent.id === 'screen' || selectedComponent.type === 'title'}
                                // title="Align Right"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={alignRightIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                            <button
                                onClick={handleAlignCenter}
                                disabled={!selectedComponent || selectedComponent.id === 'screen' || selectedComponent.type === 'title'}
                                // title="Align Center"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={alignCenterIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                        </div>

                        <div className={styles.guideControls}>
                            <button
                                className={styles.toolbarBtn}
                                onClick={handleAddVerticalGuide}
                                // title="Add Horizontal Guide"
                            >
                                <img
                                    src={guideHorizontalIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>

                            <button
                                className={styles.toolbarBtn}
                                onClick={handleAddHorizontalGuide}
                                // title="Add Vertical Guide"
                            >
                                <img
                                    src={guideVerticalIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>

                            <button
                                className={styles.toolbarBtn}
                                onClick={handleToggleFixAllGuides}
                                disabled={guides.length === 0}
                                // title={allGuidesFixed ? "Unlock All Guides" : "Lock All Guides"}
                            >
                                <img
                                    src={allGuidesFixed ? unlockIcon : lockIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>

                            <button
                                className={styles.toolbarBtn}
                                onClick={handleRemoveAllGuides}
                                disabled={guides.length === 0}
                                // title="Remove All Guides"
                            >
                                <img
                                    src={deleteGuideIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                        </div>
                        <div className={styles.clearButton1}>
                            <button
                                onClick={() => useStore.getState().toggleGrid()}
                                // title={showGrid ? "Hide Grid" : "Show Grid"}
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={gridIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                            <button
                                onClick={handleClear}
                                // title="Clear All Components"
                                className={styles.toolbarBtn}
                            >
                                <img
                                    src={clearIcon}
                                    className={styles.toolbarIcon}
                                />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default injectIntl(Editor);
