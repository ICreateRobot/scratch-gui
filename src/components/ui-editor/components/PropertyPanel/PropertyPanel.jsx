import React, { useState, useEffect } from 'react';
import useStore from '../../stores/useStore.js';
//import CodeGenerator from '../CodeGenerator/CodeGenerator.jsx';
import styles from './PropertyPanel.css';

import {FormattedMessage, injectIntl} from 'react-intl';

const PropertyPanel = ({intl}) => {
    const selectedComponent = useStore(state => state.selectedComponent);
    const updateComponent = useStore(state => state.updateComponent);
    const screenBackgroundColor = useStore(state => state.screenBackgroundColor);
    const updateScreenBackgroundColor = useStore(state => state.updateScreenBackgroundColor);
    const bringToFront = useStore(state => state.bringToFront);
    const screenWidth = useStore(state => state.SCREEN_WIDTH);
    const screenHeight = useStore(state => state.SCREEN_HEIGHT);
    const maxSquareSide = Math.min(screenWidth, screenHeight);

    const [transparentStates, setTransparentStates] = useState({});

    useEffect(() => {
        if (selectedComponent && selectedComponent.id !== 'screen') {
            const colorProps = ['backgroundColor', 'borderColor', 'color', 'fillColor', 'strokeColor', 'onColor'];
            const newStates = {};

            colorProps.forEach(prop => {
                const transparentKey = `${prop}Transparent`;
                if (selectedComponent[transparentKey] !== undefined) {
                    newStates[prop] = selectedComponent[transparentKey];
                } else {
                    newStates[prop] = false;
                }
            });

            setTransparentStates(newStates);
        }
    }, [selectedComponent]);

    const handlePropertyChange = (property, value) => {
        if (selectedComponent && selectedComponent.id === 'screen') {
            if (property === 'backgroundColor') {
                updateScreenBackgroundColor(value);
            }
            return;
        }

        if (property === 'fontSize' || property === 'index' || property === 'radius' ||
            property === 'strokeWidth' || property === 'min' || property === 'max' || property === 'value' ||
            property === 'x' || property === 'y' || property === 'w' || property === 'h' ||
            property === 'x1' || property === 'y1' || property === 'x2' || property === 'y2' ||
            property === 'sideLength') {
            value = value === '' ? 0 : Number(value);
        }

        if (property.endsWith('Transparent')) {
            const colorProp = property.replace('Transparent', '');
            updateComponent(selectedComponent.id, {
                [property]: value
            });
            setTransparentStates(prev => ({
                ...prev,
                [colorProp]: value
            }));
            return;
        }

        const colorProps = ['backgroundColor', 'borderColor', 'color', 'fillColor', 'strokeColor', 'onColor'];
        if (colorProps.includes(property) && transparentStates[property]) {
            updateComponent(selectedComponent.id, {
                [property]: value
            });
            return;
        }

        if (selectedComponent.type === 'triangle') {
            // 三角形顶点是组件内部的百分比。屏幕像素坐标、尺寸和半径统一由 store 校验。
            const pointKeys = ['point1X', 'point1Y', 'point2X', 'point2Y', 'point3X', 'point3Y'];
            if (pointKeys.includes(property)) {
                const newValue = value === '' ? 0 : Number(value);
                const clampedValue = Math.max(0, Math.min(100, newValue));
                updateComponent(selectedComponent.id, {
                    [property]: clampedValue
                });
                return;
            }
        }

        if (property === 'showGrid' || property === 'showXAxis' || property === 'showYAxis' || property === 'showTooltip') {
            value = Boolean(value);
        }

        updateComponent(selectedComponent.id, { [property]: value });
    };

    const handleScreenBackgroundChange = (color) => {
        updateScreenBackgroundColor(color);
    };

    const handleBringToFront = () => {
        bringToFront(selectedComponent.id);
    };

    const renderColorInput = (field, component) => {
        const isTransparent = transparentStates[field.key] || false;
        const currentColor = component[field.key] || (field.key === 'color' ? '#ffffff' : '#000000');

        return (
            <div className={styles.colorInputWrapper}>
                <input
                    type="color"
                    value={isTransparent ? '#000000' : currentColor}
                    onChange={(e) => handlePropertyChange(field.key, e.target.value)}
                    disabled={isTransparent}
                    style={{
                        opacity: isTransparent ? 0.5 : 1,
                        cursor: isTransparent ? 'not-allowed' : 'pointer'
                    }}
                    title={isTransparent ? "Color picker disabled in transparent mode" : "Select color"}
                />
            </div>
        );
    };

    const renderScreenBackgroundSettings = () => {
        return (
            <div className={styles.propertyPanel}>
                <div className={styles.header}>
                    <FormattedMessage
                        id="uieditor.property"
                        defaultMessage="Property"
                    />
                </div>

                <div className={styles.propertyContent}>
                    <div className={styles.propertyField}>
                        <label>
                            <FormattedMessage
                                id="uieditor.property.background"
                                defaultMessage="Background"
                            />:
                        </label>
                        <div className={styles.colorInputWrapper}>
                            <input
                                type="color"
                                value={screenBackgroundColor || '#000000'}
                                onChange={(e) => handleScreenBackgroundChange(e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    if (selectedComponent && selectedComponent.id === 'screen') {
        return renderScreenBackgroundSettings();
    }

    if (!selectedComponent) {
        return renderScreenBackgroundSettings();
    }

    // 位置的最大值取决于组件大小。尺寸字段可以填满屏幕，扩展时 store 会让组件移回画布内。
    const maxX = Math.max(0, screenWidth - selectedComponent.w);
    const maxY = Math.max(0, screenHeight - selectedComponent.h);
    const getCommonFields = () => {
        const commonFields = [
            { key: 'name', label: 'Name', type: 'text', labelId: 'uieditor.property.name',defaultLabel: 'Name:', }
        ];

        if (selectedComponent.type !== 'title') {
            commonFields.push({
                key: 'index',
                label: 'Layer',
                type: 'number',
                min: 0,
                hasBringToFront: true,
                labelId: 'uieditor.property.layer',
                defaultLabel: 'Layer'
            });
        } else {
            commonFields.push({ key: 'index', label: 'Layer', type: 'number', labelId: 'uieditor.property.layer',defaultLabel: 'Layer' });
        }

        if (selectedComponent.type !== 'title' &&
            selectedComponent.type !== 'circle' &&
            selectedComponent.type !== 'line' &&
            selectedComponent.type !== 'image' &&
            selectedComponent.type !== 'triangle') {
            commonFields.push(
                { key: 'x', label: 'X', type: 'number', min: 0, max: maxX, step: 1 ,labelId: 'uieditor.property.x',defaultLabel: 'X'},
                { key: 'y', label: 'Y', type: 'number', min: 0, max: maxY, step: 1 ,labelId: 'uieditor.property.y',defaultLabel: 'Y'},
                { key: 'w', label: 'Width', type: 'number', min: 20, max: screenWidth, step: 1 ,labelId: 'uieditor.property.width',defaultLabel: 'Width'},
                { key: 'h', label: 'Height', type: 'number', min: 20, max: screenHeight, step: 1 ,labelId: 'uieditor.property.height',defaultLabel: 'Height'}
            );
        }

        if (selectedComponent.type === 'circle' || selectedComponent.type === 'triangle') {
            commonFields.push(
                { key: 'x', label: 'X', type: 'number', min: 0, max: maxX, step: 1 ,labelId: 'uieditor.property.x',defaultLabel: 'X'},
                { key: 'y', label: 'Y', type: 'number', min: 0, max: maxY, step: 1 ,labelId: 'uieditor.property.y',defaultLabel: 'Y'}
            );
        }
        return commonFields;
    };

    const typeSpecificFields = {
        title: [
            { key: 'text', label: 'Text', type: 'text' ,labelId: 'uieditor.property.text',defaultLabel: 'Text'},
            { key: 'color', label: 'Color', type: 'color' ,labelId: 'uieditor.property.color',defaultLabel: 'Color'},
            { key: 'backgroundColor', label: 'Background', type: 'color' ,labelId: 'uieditor.property.background',defaultLabel: 'Background'},
            {
                key: 'fontSize', label: 'Font Size', type: 'select', options: [
                    { value: 12, label: 'Small' },
                    { value: 18, label: 'Medium' },
                    { value: 24, label: 'Large' }
                ], defaultValue: 18 ,labelId: 'uieditor.property.fontSize',defaultLabel: 'Font Size'
            },
        ],
        label: [
            { key: 'text', label: 'Text', type: 'text',labelId: 'uieditor.property.text',defaultLabel: 'Text' },
            { key: 'color', label: 'Color', type: 'color' ,labelId: 'uieditor.property.color',defaultLabel: 'Color'},
            { key: 'backgroundColor', label: 'Background', type: 'color', type: 'color' ,labelId: 'uieditor.property.background',defaultLabel: 'Background' },
            {
                key: 'fontSize', label: 'Font Size', type: 'select', options: [
                    { value: 12, label: 'Small' },
                    { value: 18, label: 'Medium' },
                    { value: 24, label: 'Large' }
                ], defaultValue: 12 ,labelId: 'uieditor.property.fontSize',defaultLabel: 'Font Size'
            },
        ],
        rectangle: [
            { key: 'backgroundColor', label: 'Background', type: 'color' ,labelId: 'uieditor.property.background',defaultLabel: 'Background'},
            { key: 'borderColor', label: 'Border', type: 'color' ,labelId: 'uieditor.property.borderColor',defaultLabel: 'Border'}
        ],
        circle: [
            { key: 'radius', label: 'Radius', type: 'number', min: 10, max: maxSquareSide / 2, step: 1 ,labelId: 'uieditor.property.radius',defaultLabel: 'Radius'},
            { key: 'backgroundColor', label: 'Background', type: 'color' ,labelId: 'uieditor.property.background',defaultLabel: 'Background'},
            { key: 'borderColor', label: 'Border', type: 'color' ,labelId: 'uieditor.property.borderColor',defaultLabel: 'Border'},
        ],
        line: [
            { key: 'x2', label: 'x1', type: 'number', min: 0, max: screenWidth - 1, step: 1 ,labelId: 'uieditor.property.x1',defaultLabel: 'x1'},
            { key: 'y2', label: 'y1', type: 'number', min: 0, max: screenHeight - 1, step: 1 ,labelId: 'uieditor.property.y1',defaultLabel: 'y1'},
            { key: 'x1', label: 'x2', type: 'number', min: 0, max: screenWidth - 1, step: 1 ,labelId: 'uieditor.property.x2',defaultLabel: 'x2'},
            { key: 'y1', label: 'y2', type: 'number', min: 0, max: screenHeight - 1, step: 1 ,labelId: 'uieditor.property.y2',defaultLabel: 'y2'},
            { key: 'strokeColor', label: 'Color', type: 'color' ,labelId: 'uieditor.property.strokeColor',defaultLabel: 'Border'},
        ],
        triangle: [
            { key: 'sideLength', label: 'Side Length', type: 'number', min: 20, max: maxSquareSide, step: 1 },
            { key: 'point1X', label: 'Point 1 X', type: 'number', min: 0, max: 100, step: 1, placeholder: '0-100' },
            { key: 'point1Y', label: 'Point 1 Y', type: 'number', min: 0, max: 100, step: 1, placeholder: '0-100' },
            { key: 'point2X', label: 'Point 2 X', type: 'number', min: 0, max: 100, step: 1, placeholder: '0-100' },
            { key: 'point2Y', label: 'Point 2 Y', type: 'number', min: 0, max: 100, step: 1, placeholder: '0-100' },
            { key: 'point3X', label: 'Point 3 X', type: 'number', min: 0, max: 100, step: 1, placeholder: '0-100' },
            { key: 'point3Y', label: 'Point 3 Y', type: 'number', min: 0, max: 100, step: 1, placeholder: '0-100' },
            { key: 'fillColor', label: 'Fill Color', type: 'color' },
            { key: 'borderColor', label: 'Border Color', type: 'color' },
            { key: 'borderWidth', label: 'Border Width', type: 'number', min: 0, max: 20 }
        ],
        image: [
            { key: 'x', label: 'X', type: 'number', min: 0, max: maxX, step: 1 ,labelId: 'uieditor.property.x',defaultLabel: 'X'},
            { key: 'y', label: 'Y', type: 'number', min: 0, max: maxY, step: 1,labelId: 'uieditor.property.y',defaultLabel: 'Y' },
            { key: 'src', label: 'Path', type: 'text' ,labelId: 'uieditor.property.path',defaultLabel: 'Path'}
        ],
        // text: [
        //     { key: 'text', label: 'Text Content', type: 'text' },
        //     {
        //         key: 'fontSize', label: 'FontSize', type: 'select', options: [
        //             { value: 12, label: 'Small' },
        //             { value: 14, label: 'Medium' },
        //             { value: 16, label: 'Large' }
        //         ], defaultValue: 14
        //     },
        //     { key: 'color', label: 'Color', type: 'color' },
        //     { key: 'backgroundColor', label: 'Background', type: 'color' },
        // ],
        button: [
            { key: 'text', label: 'Text', type: 'text' ,labelId: 'uieditor.property.text',defaultLabel: 'Text'},
            {
                key: 'fontSize', label: 'Font Size', type: 'select', options: [
                    { value: 12, label: 'Small' },
                    { value: 18, label: 'Medium' },
                    { value: 24, label: 'Large' }
                ], defaultValue: 12 ,labelId: 'uieditor.property.fontSize',defaultLabel: 'Font Size'
            },
            { key: 'color', label: 'Color', type: 'color' ,labelId: 'uieditor.property.color',defaultLabel: 'Color'},
            { key: 'backgroundColor', label: 'Background', type: 'color' ,labelId: 'uieditor.property.background',defaultLabel: 'Background'}
        ],
        switch: [
            { key: 'backgroundColor', label: 'Background', type: 'color' ,labelId: 'uieditor.property.background',defaultLabel: 'Background'},
            { key: 'onColor', label: 'On Color', type: 'color' ,labelId: 'uieditor.property.onColor',defaultLabel: 'On Color'}
        ],
        slider: [
            { key: 'min', label: 'Min', type: 'number', min: 0 ,labelId: 'uieditor.property.min',defaultLabel: 'Min'},
            { key: 'max', label: 'Max', type: 'number' ,labelId: 'uieditor.property.max',defaultLabel: 'Max'},
            { key: 'value', label: 'Value', type: 'number', min: 0 ,labelId: 'uieditor.property.value',defaultLabel: 'Value'},
            { key: 'fillColor', label: 'Color', type: 'color' ,labelId: 'uieditor.property.color',defaultLabel: 'Color'}
        ]
    };

    const getInputValue = (component, key, defaultValue = '') => {
        const value = component[key];

        if (key === 'w' && component.type === 'triangle') {
            return component.sideLength !== undefined ? component.sideLength : defaultValue;
        }

        if (value === 0 || value === '0') {
            return '';
        }

        return value !== undefined && value !== null ? value : defaultValue;
    };

    const renderPropertyFields = () => {
        const commonFields = getCommonFields();
        const specificFields = typeSpecificFields[selectedComponent.type] || [];
        const fields = [...commonFields, ...specificFields];

        return fields.map(field => {
            // 属性随组件类型变化，使用字段配置里的翻译 ID 和默认文案在运行时翻译。
            const label = field.labelId ?
                intl.formatMessage({id: field.labelId, defaultMessage: field.defaultLabel}) : field.label;
            if (field.type === 'color') {
                return (
                    <div key={field.key} className={styles.propertyField}>
                        <label>{label}:</label>
                        {renderColorInput(field, selectedComponent)}
                    </div>
                );
            }

            if (field.type === 'select') {
                const currentValue = selectedComponent[field.key] !== undefined
                    ? selectedComponent[field.key]
                    : field.defaultValue || '';

                return (
                    <div key={field.key} className={styles.propertyField}>
                        <label>{label}:</label>
                        <select
                            value={currentValue}
                            onChange={(e) => handlePropertyChange(field.key, e.target.value)}
                        >
                            {field.options.map(option => {
                                if (typeof option === 'object') {
                                    return (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    );
                                }
                                return (
                                    <option key={option} value={option}>
                                        {option}
                                    </option>
                                );
                            })}
                        </select>
                    </div>
                );
            }

            return (
                <div key={field.key} className={styles.propertyField}>
                    <label>{label}:</label>
                    {/* <div className={`${styles.inputGroup} ${field.key === 'index' ? styles.indexInputGroup : ''}`}> */}
                    <div className={styles.inputGroup}>
                        {field.type === 'text' && (
                            <input
                                type="text"
                                value={getInputValue(selectedComponent, field.key, '')}
                                onChange={(e) => handlePropertyChange(field.key, e.target.value)}
                            />
                        )}
                        {field.type === 'number' && (
                            <input
                                type="number"
                                value={getInputValue(selectedComponent, field.key, '')}
                                onChange={(e) => handlePropertyChange(field.key, e.target.value)}
                                placeholder="0"
                                min={field.min}
                                max={field.max}
                                step={field.step || 1}
                                onWheel={(e) => e.target.blur()}
                            />
                        )}
                        {field.type === 'checkbox' && (
                            <input
                                type="checkbox"
                                checked={selectedComponent[field.key] !== false}
                                onChange={(e) => handlePropertyChange(field.key, e.target.checked)}
                            />
                        )}
                    </div>
                </div>
            );
        });
    };

    return (
        <div className={styles.propertyPanel}>
            <div className={styles.header}>
                <FormattedMessage
                    id="uieditor.property"
                    defaultMessage="Property"
                />
            </div>
            
            <div className={styles.propertyContent}>
                {/* <div className={styles.componentInfo}>
                    <strong>Type:</strong> {selectedComponent.type}
                    {selectedComponent.type === 'title' && (
                        <div style={{ fontSize: '12px', color: '#7f8c8d', marginTop: '5px' }}>
                            (This component is fixed and cannot be moved)
                        </div>
                    )}
                    {selectedComponent.type === 'line' && (
                        <div style={{ fontSize: '12px', color: '#7f8c8d', marginTop: '5px' }}>
                            (x1,y1: right/bottom border, x2,y2: left/top border)
                        </div>
                    )}
                </div> */}

                {renderPropertyFields()}
            </div>
        </div>
    );
};

export default injectIntl(PropertyPanel);
