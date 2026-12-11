import React from 'react';
import useStore from '../../stores/useStore.js';
import styles from './ComponentPanel.css';

// SVG 图标
import titleIcon from '../../assets/icons/title.svg';
import labelIcon from '../../assets/icons/label.svg';
import rectangleIcon from '../../assets/icons/rectangle.svg';
import circleIcon from '../../assets/icons/circle.svg';
import lineIcon from '../../assets/icons/line.svg';
import imageIcon from '../../assets/icons/image.svg';

import {injectIntl} from 'react-intl';

// 组件栏只列出当前可以点击或拖入画布的组件。
// Button、Switch、Slider 暂时从这里隐藏，旧设计中的这三类组件仍由画布读取和渲染。
const componentTypes = [
    { type: 'title', name: 'title', icon: titleIcon, nameId: 'uieditor.component.title',defaultLabel: 'title' },
    { type: 'label', name: 'label', icon: labelIcon, nameId: 'uieditor.component.label',defaultLabel: 'label' },
    { type: 'rectangle', name: 'rectangle', icon: rectangleIcon, nameId: 'uieditor.component.rectangle',defaultLabel: 'rectangle' },
    { type: 'circle', name: 'circle', icon: circleIcon, nameId: 'uieditor.component.circle',defaultLabel: 'circle' },
    { type: 'line', name: 'line', icon: lineIcon, nameId: 'uieditor.component.line',defaultLabel: 'line' },
    { type: 'image', name: 'image', icon: imageIcon, nameId: 'uieditor.component.image',defaultLabel: 'image' },
];

const ComponentPanel = ({intl}) => {
    const addComponent = useStore(state => state.addComponent);

    const handleDragStart = (e, type) => {
        e.dataTransfer.setData('componentType', type);
    };

    const handleClick = (type) => {
        addComponent(type);
    };

    return (
        <div className={styles.componentPanelContainer}>
            <div className={styles.componentLibrary}>
                <div className={styles.componentList}>
                    {componentTypes.map(comp => (
                        <div
                            key={comp.type}
                            className={styles.componentItem}
                            draggable
                            onDragStart={(e) => handleDragStart(e, comp.type)}
                            onClick={() => handleClick(comp.type)}
                        >
                            <img
                                src={comp.icon}
                                alt={comp.name}
                                className={styles.componentSvgIcon}
                            />
                            <span className={styles.componentName}>
                                {/* 组件名称由配置表提供，在运行时查询对应翻译。 */}
                                {intl.formatMessage({id: comp.nameId, defaultMessage: comp.defaultLabel})}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default injectIntl(ComponentPanel);
