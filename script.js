// --- Core DOM Nodes Mapping ---
const imageInput = document.getElementById('imageInput');
const overlayInput = document.getElementById('overlayInput');
const uploadBox = document.getElementById('uploadBox');
const editorStudio = document.getElementById('editorStudio');
const canvas = document.getElementById('mainCanvas');
const ctx = canvas.getContext('2d');
const cropBox = document.getElementById('cropBox');
const fontSizeSlider = document.getElementById('fontSizeSlider');
const fontSizeVal = document.getElementById('fontSizeVal');
const textInput = document.getElementById('textInput');
const textColor = document.getElementById('textColor');
const fontFamilySelect = document.getElementById('fontFamilySelect');
const deleteTextBtn = document.getElementById('deleteTextBtn');

const imageEditControls = document.getElementById('imageEditControls');
const overlayWidthSlider = document.getElementById('overlayWidthSlider');
const widthVal = document.getElementById('widthVal');
const overlayOpacitySlider = document.getElementById('overlayOpacitySlider');

// --- Global Application States ---
let originalImg = new Image();
let elementsToRender = []; 
let isCroppingTabActive = false;

let selectedElement = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };

let cropMetrics = { left: 0, top: 0, width: 0, height: 0 };
let activeCropHandle = null;
let isDraggingCropBox = false;
let cropStartMouse = { x: 0, y: 0 };
let cropStartMetrics = { left: 0, top: 0, width: 0, height: 0 };

// --- 1. Clean & Direct Image Upload Pipeline ---
imageInput.addEventListener('change', function(e) {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        const reader = new FileReader();
        
        reader.onload = function(event) {
            originalImg = new Image();
            originalImg.onload = function() {
                // Directly match canvas dimensions to the original uploaded image file
                canvas.width = originalImg.width;
                canvas.height = originalImg.height;
                
                // Reset layers and active selections cleanly
                elementsToRender = []; 
                selectedElement = null;
                
                // Instantly open the editor workspace interface layout
                uploadBox.style.display = 'none';
                editorStudio.style.display = 'flex';
                
                // Initialize rendering pass and workspace core controls
                applyAllEffects();
                setupInteractionEvents();
                switchTab('adjust', document.querySelector("button[onclick*='adjust']"));
            };
            originalImg.src = event.target.result;
        };
        reader.readAsDataURL(file);
    }
});

// --- 2. Tab Navigation Router Component ---
function switchTab(tabId, btnElement) {
    document.querySelectorAll('.control-group').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.toolbar button').forEach(el => el.classList.remove('active'));
    
    const groupNode = document.getElementById(`group-${tabId}`);
    if(groupNode) groupNode.classList.add('show');
    if(btnElement) btnElement.classList.add('active');

    if (tabId === 'crop') {
        isCroppingTabActive = true;
        selectedElement = null;
        applyAllEffects();
        initializeCropBoxOverlay();
    } else {
        isCroppingTabActive = false;
        cropBox.style.display = 'none';
        canvas.style.cursor = 'default';
        applyAllEffects();
    }
}

// --- 3. Base Composite Core Render Engine ---
function applyAllEffects() {
    if (!originalImg.width) return; 
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();

    // Canvas Background Transparency Level Sliders
    const opacityVal = document.getElementById('layerOpacity').value / 100;
    ctx.globalAlpha = opacityVal;

    // Compile CSS Canvas Adjustment Strings
    const bVal = document.getElementById('brightness').value;
    const cVal = document.getElementById('contrast').value;
    const filterPreset = document.getElementById('filterPreset').value;

    let filterString = `brightness(${bVal}%) contrast(${cVal}%)`;
    if (filterPreset !== 'none') filterString += ` ${filterPreset}`;
    ctx.filter = filterString;

    ctx.drawImage(originalImg, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    // Multi-Layer Custom Elements Paint Processing Loop
    elementsToRender.forEach(item => {
        ctx.save();
        if (item.type === 'text') {
            ctx.fillStyle = item.color;
            ctx.font = `bold ${item.fontSize}px ${item.fontFamily}`;
            ctx.textBaseline = "top";
            
            const metrics = ctx.measureText(item.content);
            item.w = metrics.width;
            item.h = parseInt(item.fontSize); 
            ctx.fillText(item.content, item.x, item.y);
        } else if (item.type === 'image') {
            ctx.globalAlpha = (item.opacity !== undefined ? item.opacity : 100) / 100;
            ctx.drawImage(item.imgElement, item.x, item.y, item.w, item.h);
        }

        // Active Selection Box Border Outline Blueprint
        if (item === selectedElement && !isCroppingTabActive) {
            ctx.strokeStyle = '#00adb5';
            ctx.lineWidth = 2;
            ctx.strokeRect(item.x - 4, item.y - 4, item.w + 8, item.h + 8);
        }
        ctx.restore();
    });
    
    // Manage Component Control Visibility States
    if (selectedElement && selectedElement.type === 'text') {
        deleteTextBtn.style.display = 'inline-block';
        imageEditControls.style.display = 'none';
    } else if (selectedElement && selectedElement.type === 'image') {
        deleteTextBtn.style.display = 'none';
        imageEditControls.style.display = 'block';
    } else {
        deleteTextBtn.style.display = 'none';
        imageEditControls.style.display = 'none';
    }
}

// --- 4. Interactive Layer Mouse Drag Coordinate Target Calculations ---
function getCanvasCoordinates(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
    };
}

function setupInteractionEvents() {
    canvas.onmousedown = function(e) {
        if (isCroppingTabActive) return;
        const mouse = getCanvasCoordinates(e);
        
        let found = false;
        for (let i = elementsToRender.length - 1; i >= 0; i--) {
            const el = elementsToRender[i];
            if (mouse.x >= el.x && mouse.x <= el.x + el.w && mouse.y >= el.y && mouse.y <= el.y + el.h) {
                selectedElement = el;
                isDragging = true;
                dragOffset.x = mouse.x - el.x;
                dragOffset.y = mouse.y - el.y;
                canvas.style.cursor = 'move';
                
                if(el.type === 'text') {
                    switchTab('text', document.querySelector("button[onclick*='text']"));
                    textInput.value = el.content;
                    textColor.value = el.color;
                    fontFamilySelect.value = el.fontFamily;
                    fontSizeSlider.value = el.fontSize;
                    fontSizeVal.innerText = el.fontSize + "px";
                } else if (el.type === 'image') {
                    switchTab('overlay', document.querySelector("button[onclick*='overlay']"));
                    overlayWidthSlider.max = Math.max(canvas.width, el.w * 2);
                    overlayWidthSlider.value = Math.round(el.w);
                    widthVal.innerText = Math.round(el.w) + "px";
                    overlayOpacitySlider.value = el.opacity || 100;
                }
                found = true;
                break;
            }
        }

        if (!found) { selectedElement = null; }
        applyAllEffects();
    };

    window.addEventListener('mousemove', function(e) {
        if (isDragging && selectedElement && !isCroppingTabActive) {
            const mouse = getCanvasCoordinates(e);
            selectedElement.x = mouse.x - dragOffset.x;
            selectedElement.y = mouse.y - dragOffset.y;
            applyAllEffects();
        }
    });

    window.addEventListener('mouseup', function() {
        if (isDragging) {
            isDragging = false;
            canvas.style.cursor = 'default';
        }
    });
}

// --- 5. Layer Modifiers Data Synchronizers (Text & Overlays) ---
function updateSelectedTextProperty(property, value) {
    if (property === 'fontSize') fontSizeVal.innerText = value + "px";
    if (selectedElement && selectedElement.type === 'text') {
        selectedElement[property] = value;
        applyAllEffects();
    }
}

function updateSelectedImageProperty(property, value) {
    if (selectedElement && selectedElement.type === 'image') {
        selectedElement[property] = parseFloat(value);
        applyAllEffects();
    }
}

function scaleSelectedImageWidth(newWidth) {
    if (selectedElement && selectedElement.type === 'image') {
        const targetW = parseFloat(newWidth);
        selectedElement.w = targetW;
        selectedElement.h = targetW / selectedElement.aspectRatio; 
        widthVal.innerText = Math.round(targetW) + "px";
        applyAllEffects();
    }
}

function createNewTextOverlay() {
    const textVal = textInput.value.trim() ? textInput.value : "New Text";
    const colorVal = textColor.value;
    const fontVal = fontFamilySelect.value;
    const sizeVal = fontSizeSlider.value;

    const newTextObj = {
        type: 'text',
        content: textVal,
        color: colorVal,
        fontFamily: fontVal,
        fontSize: sizeVal,
        x: canvas.width / 4,
        y: canvas.height / 4,
        w: 100, 
        h: parseInt(sizeVal)
    };

    elementsToRender.push(newTextObj);
    selectedElement = newTextObj; 
    applyAllEffects();
}

function addGraphicOverlay(event) {
    if (event.target.files && event.target.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const extraImg = new Image();
            extraImg.onload = function() {
                const defaultWidth = canvas.width / 4;
                const currentAspectRatio = extraImg.width / extraImg.height;
                const defaultHeight = defaultWidth / currentAspectRatio;
                
                const newImgObj = {
                    type: 'image',
                    imgElement: extraImg,
                    x: 40,
                    y: 40,
                    w: defaultWidth,
                    h: defaultHeight,
                    aspectRatio: currentAspectRatio, 
                    opacity: 100 
                };
                elementsToRender.push(newImgObj);
                selectedElement = newImgObj;
                
                overlayWidthSlider.max = Math.max(canvas.width, defaultWidth * 2);
                overlayWidthSlider.value = Math.round(defaultWidth);
                widthVal.innerText = Math.round(defaultWidth) + "px";
                overlayOpacitySlider.value = 100;
                
                applyAllEffects();
            };
            extraImg.src = e.target.result;
        };
        reader.readAsDataURL(event.target.files[0]);
    }
}

function deleteSelectedElement() {
    if (selectedElement) {
        elementsToRender = elementsToRender.filter(el => el !== selectedElement);
        selectedElement = null;
        applyAllEffects();
    }
}

// --- 6. Handle-Driven Interactive Cropping Box Component ---
function initializeCropBoxOverlay() {
    const rect = canvas.getBoundingClientRect();
    cropMetrics.width = rect.width * 0.8;
    cropMetrics.height = rect.height * 0.8;
    cropMetrics.left = (rect.width - cropMetrics.width) / 2;
    cropMetrics.top = (rect.height - cropMetrics.height) / 2;
    updateCropBoxDOMStyles();
    cropBox.style.display = 'block';
}

function updateCropBoxDOMStyles() {
    cropBox.style.left = cropMetrics.left + 'px';
    cropBox.style.top = cropMetrics.top + 'px';
    cropBox.style.width = cropMetrics.width + 'px';
    cropBox.style.height = cropMetrics.height + 'px';
}

document.querySelectorAll('.crop-handle').forEach(handle => {
    handle.onmousedown = function(e) {
        e.stopPropagation();
        activeCropHandle = this.getAttribute('data-handle');
        cropStartMouse.x = e.clientX;
        cropStartMouse.y = e.clientY;
        cropStartMetrics = { ...cropMetrics };
    };
});

cropBox.onmousedown = function(e) {
    isDraggingCropBox = true;
    cropStartMouse.x = e.clientX;
    cropStartMouse.y = e.clientY;
    cropStartMetrics = { ...cropMetrics };
};

window.addEventListener('mousemove', function(e) {
    if (!isCroppingTabActive) return;

    const deltaX = e.clientX - cropStartMouse.x;
    const deltaY = e.clientY - cropStartMouse.y;
    const containerRect = canvas.getBoundingClientRect();

    if (isDraggingCropBox) {
        let nextLeft = cropStartMetrics.left + deltaX;
        let nextTop = cropStartMetrics.top + deltaY;

        if (nextLeft < 0) nextLeft = 0;
        if (nextTop < 0) nextTop = 0;
        if (nextLeft + cropMetrics.width > containerRect.width) nextLeft = containerRect.width - cropMetrics.width;
        if (nextTop + cropMetrics.height > containerRect.height) nextTop = containerRect.height - cropMetrics.height;

        cropMetrics.left = nextLeft;
        cropMetrics.top = nextTop;
        updateCropBoxDOMStyles();
    } else if (activeCropHandle) {
        if (activeCropHandle === 'br') {
            cropMetrics.width = Math.max(30, cropStartMetrics.width + deltaX);
            cropMetrics.height = Math.max(30, cropStartMetrics.height + deltaY);
        } else if (activeCropHandle === 'bl') {
            const potentialWidth = cropStartMetrics.width - deltaX;
            if (potentialWidth > 30) {
                cropMetrics.left = cropStartMetrics.left + deltaX;
                cropMetrics.width = potentialWidth;
            }
            cropMetrics.height = Math.max(30, cropStartMetrics.height + deltaY);
        } else if (activeCropHandle === 'tr') {
            cropMetrics.width = Math.max(30, cropStartMetrics.width + deltaX);
            const potentialHeight = cropStartMetrics.height - deltaY;
            if (potentialHeight > 30) {
                cropMetrics.top = cropStartMetrics.top + deltaY;
                cropMetrics.height = potentialHeight;
            }
        } else if (activeCropHandle === 'tl') {
            const potentialWidth = cropStartMetrics.width - deltaX;
            const potentialHeight = cropStartMetrics.height - deltaY;
            if (potentialWidth > 30) {
                cropMetrics.left = cropStartMetrics.left + deltaX;
                cropMetrics.width = potentialWidth;
            }
            if (potentialHeight > 30) {
                cropMetrics.top = cropStartMetrics.top + deltaY;
                cropMetrics.height = potentialHeight;
            }
        }

        if(cropMetrics.left < 0) cropMetrics.left = 0;
        if(cropMetrics.top < 0) cropMetrics.top = 0;
        if(cropMetrics.left + cropMetrics.width > containerRect.width) cropMetrics.width = containerRect.width - cropMetrics.left;
        if(cropMetrics.top + cropMetrics.height > containerRect.height) cropMetrics.height = containerRect.height - cropMetrics.top;

        updateCropBoxDOMStyles();
    }
});

window.addEventListener('mouseup', function() {
    isDraggingCropBox = false;
    activeCropHandle = null;
});

function applyCrop() {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const targetX = cropMetrics.left * scaleX;
    const targetY = cropMetrics.top * scaleY;
    const targetWidth = cropMetrics.width * scaleX;
    const targetHeight = cropMetrics.height * scaleY;

    if (targetWidth <= 0 || targetHeight <= 0) return;
    
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    tempCanvas.width = targetWidth;
    tempCanvas.height = targetHeight;

    tempCtx.drawImage(canvas, targetX, targetY, targetWidth, targetHeight, 0, 0, targetWidth, targetHeight);

    originalImg = new Image();
    originalImg.onload = function() {
        canvas.width = originalImg.width;
        canvas.height = originalImg.height;
        elementsToRender = []; 
        selectedElement = null;
        applyAllEffects();
        cropBox.style.display = 'none';
        isCroppingTabActive = false;
    };
    originalImg.src = tempCanvas.toDataURL();
}

// --- 7. Direct Download Compilation Node ---
function downloadImage() {
    const link = document.createElement('a');
    link.download = 'edited-image.png';
    link.href = canvas.toDataURL('image/png', 1.0);
    link.click();
}
