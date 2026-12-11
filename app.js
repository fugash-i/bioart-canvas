/* BioArt Canvas — ローカル完結のCanva的レイアウトツール */

const SLIDE_W = 1280;
const SLIDE_H = 720;
const ASSETS = (window.BIOART_ASSETS || []);
const STORAGE_KEY = "bioart-canvas-project-v1";

// ─── Fabric canvas setup ───
const canvas = new fabric.Canvas("mainCanvas", {
  width: SLIDE_W,
  height: SLIDE_H,
  backgroundColor: "#ffffff",
  preserveObjectStacking: true,
});

// ─── Slides ───
let slides = [{ json: null, bg: "#ffffff" }];
let currentSlide = 0;

function captureCurrentSlide() {
  slides[currentSlide].json = canvas.toJSON();
  slides[currentSlide].bg = canvas.backgroundColor;
}

function loadSlide(index) {
  captureCurrentSlide();
  currentSlide = index;
  const slide = slides[index];
  if (slide.json) {
    canvas.loadFromJSON(slide.json, () => {
      canvas.backgroundColor = slide.bg || "#ffffff";
      canvas.renderAll();
      bgColorInput.value = rgbToHex(canvas.backgroundColor);
      renderSlideStrip();
      scheduleAutosave();
    });
  } else {
    canvas.clear();
    canvas.backgroundColor = slide.bg || "#ffffff";
    canvas.renderAll();
    bgColorInput.value = rgbToHex(canvas.backgroundColor);
    renderSlideStrip();
  }
}

function addSlide() {
  captureCurrentSlide();
  slides.push({ json: null, bg: "#ffffff" });
  loadSlide(slides.length - 1);
}

function removeSlide(index) {
  if (slides.length === 1) return;
  slides.splice(index, 1);
  const next = Math.max(0, index === currentSlide ? index - 1 : currentSlide - (index < currentSlide ? 1 : 0));
  currentSlide = 0; // force reload path below to not re-capture stale slide
  loadSlide(Math.min(next, slides.length - 1));
}

function rgbToHex(c) {
  if (!c || typeof c !== "string") return "#ffffff";
  if (c.startsWith("#")) return c;
  return "#ffffff";
}

function renderSlideStrip() {
  slideStrip.innerHTML = "";
  slides.forEach((s, i) => {
    const thumb = document.createElement("div");
    thumb.className = "slide-thumb" + (i === currentSlide ? " active" : "");
    thumb.title = `スライド ${i + 1}`;
    thumb.style.background = (i === currentSlide ? canvas.backgroundColor : s.bg) || "#ffffff";
    thumb.textContent = "";
    const label = document.createElement("div");
    label.style.cssText = "position:absolute;bottom:2px;left:4px;font-size:9px;color:#999;";
    label.textContent = i + 1;
    thumb.appendChild(label);
    if (slides.length > 1) {
      const rm = document.createElement("div");
      rm.className = "slide-remove";
      rm.textContent = "×";
      rm.onclick = (e) => { e.stopPropagation(); removeSlide(i); };
      thumb.appendChild(rm);
    }
    thumb.onclick = () => { if (i !== currentSlide) loadSlide(i); };
    slideStrip.appendChild(thumb);
  });
  const addBtn = document.createElement("div");
  addBtn.className = "slide-add";
  addBtn.textContent = "+";
  addBtn.onclick = addSlide;
  slideStrip.appendChild(addBtn);
}

// ─── Asset sidebar ───
const categorySet = new Set();
ASSETS.forEach(a => (a.category || "").split(",").map(s => s.trim()).filter(Boolean).forEach(c => categorySet.add(c)));
[...categorySet].sort().forEach(c => {
  const opt = document.createElement("option");
  opt.value = c;
  opt.textContent = c;
  categorySelect.appendChild(opt);
});

function assetPath(asset) {
  // typeが無い旧形式データはsvg扱いにしておく（後方互換）
  const dir = asset.type === "png" ? "png" : "svg";
  return `assets/${dir}/${asset.file}`;
}

function renderAssetGrid() {
  const q = searchInput.value.trim().toLowerCase();
  const cat = categorySelect.value;
  const filtered = ASSETS.filter(a => {
    const matchesQ = !q || a.title.toLowerCase().includes(q);
    const matchesCat = !cat || (a.category || "").split(",").map(s => s.trim()).includes(cat);
    return matchesQ && matchesCat;
  }).slice(0, 200);

  assetCount.textContent = `${filtered.length} / ${ASSETS.length} 件`;
  assetGrid.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "asset-empty";
    empty.textContent = "該当する素材がありません";
    assetGrid.appendChild(empty);
    return;
  }
  filtered.forEach(asset => {
    const item = document.createElement("div");
    item.className = "asset-item";
    item.draggable = true;
    item.title = asset.title;

    const img = document.createElement("img");
    img.src = assetPath(asset);
    img.loading = "lazy";
    item.appendChild(img);

    const label = document.createElement("div");
    label.className = "asset-title";
    label.textContent = asset.title;
    item.appendChild(label);

    item.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/bioart-asset", JSON.stringify(asset));
      e.dataTransfer.effectAllowed = "copy";
    });
    item.addEventListener("click", () => addAssetToCanvas(asset));

    assetGrid.appendChild(item);
  });
}

searchInput.addEventListener("input", renderAssetGrid);
categorySelect.addEventListener("change", renderAssetGrid);

// ─── Adding assets to canvas ───
function placeObjectOnCanvas(obj, position, maxDim = 220) {
  const scale = Math.min(maxDim / obj.width, maxDim / obj.height, 1) || 1;
  obj.set({
    left: position ? position.x : SLIDE_W / 2,
    top: position ? position.y : SLIDE_H / 2,
    originX: "center",
    originY: "center",
    scaleX: scale,
    scaleY: scale,
  });
  canvas.add(obj);
  canvas.setActiveObject(obj);
  canvas.renderAll();
  scheduleAutosave();
}

function addAssetToCanvas(asset, position) {
  const path = assetPath(asset);
  if (asset.type === "png") {
    fabric.Image.fromURL(path, (img) => {
      img.bioartTitle = asset.title;
      placeObjectOnCanvas(img, position);
    }, { crossOrigin: "anonymous" });
    return;
  }
  fabric.loadSVGFromURL(path, (objects, options) => {
    const obj = fabric.util.groupSVGElements(objects, options);
    obj.bioartTitle = asset.title;
    placeObjectOnCanvas(obj, position);
  });
}

// ─── ローカル画像の追加（BioArtに無い画像をユーザーが持ち込む） ───
function addLocalImageToCanvas(file, position) {
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      fabric.loadSVGFromString(dataUrl.split(",")[1] ? atob(dataUrl.split(",")[1]) : "", (objects, options) => {
        const obj = fabric.util.groupSVGElements(objects, options);
        placeObjectOnCanvas(obj, position, 300);
      });
      return;
    }
    fabric.Image.fromURL(dataUrl, (img) => {
      placeObjectOnCanvas(img, position, 300);
    });
  };
  reader.readAsDataURL(file);
}

addImageBtn.addEventListener("click", () => addImageInput.click());
addImageInput.addEventListener("change", (e) => {
  Array.from(e.target.files).forEach((file) => addLocalImageToCanvas(file));
  addImageInput.value = "";
});

const canvasWrap = document.querySelector(".canvas-wrap");
canvasWrap.addEventListener("dragover", (e) => e.preventDefault());
canvasWrap.addEventListener("drop", (e) => {
  e.preventDefault();
  const rect = canvas.upperCanvasEl.getBoundingClientRect();
  const scaleX = SLIDE_W / rect.width;
  const scaleY = SLIDE_H / rect.height;
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;

  // 1. サイドバーのBioArt素材のドラッグ
  const raw = e.dataTransfer.getData("text/bioart-asset");
  if (raw) {
    addAssetToCanvas(JSON.parse(raw), { x, y });
    return;
  }
  // 2. Finder等からのローカルファイルのドラッグ
  const files = Array.from(e.dataTransfer.files || []).filter(f => f.type.startsWith("image/") || f.name.toLowerCase().endsWith(".svg"));
  files.forEach((file, i) => addLocalImageToCanvas(file, { x: x + i * 20, y: y + i * 20 }));
});

// ─── 汎用図形（矢印・線・四角・円）: BioArtに無い基本図形はネイティブ描画で用意 ───
function addShapeToCanvas(kind) {
  const stroke = "#1a1917";
  let obj;
  if (kind === "line") {
    obj = new fabric.Line([0, 0, 220, 0], { stroke, strokeWidth: 4 });
  } else if (kind === "arrow") {
    // 矢印 = 線 + 矢じり(三角形)のグループ
    const shaft = new fabric.Line([0, 0, 180, 0], { stroke, strokeWidth: 4 });
    const head = new fabric.Triangle({
      width: 20, height: 24, fill: stroke,
      left: 180, top: 0, originX: "center", originY: "center", angle: 90,
    });
    obj = new fabric.Group([shaft, head]);
  } else if (kind === "rect") {
    obj = new fabric.Rect({ width: 180, height: 120, fill: "transparent", stroke, strokeWidth: 3 });
  } else if (kind === "circle") {
    obj = new fabric.Ellipse({ rx: 90, ry: 60, fill: "transparent", stroke, strokeWidth: 3 });
  } else {
    return;
  }
  placeObjectOnCanvas(obj, null, 300);
}

document.querySelectorAll("[data-shape]").forEach((btn) => {
  btn.addEventListener("click", () => addShapeToCanvas(btn.dataset.shape));
});

// ─── Toolbar actions ───
addTextBtn.addEventListener("click", () => {
  const text = new fabric.Textbox("テキストを入力", {
    left: SLIDE_W / 2,
    top: SLIDE_H / 2,
    originX: "center",
    originY: "center",
    fontSize: 32,
    fill: "#1a1917",
    fontFamily: "Helvetica Neue, Arial, sans-serif",
  });
  canvas.add(text);
  canvas.setActiveObject(text);
  canvas.renderAll();
  scheduleAutosave();
});

bringFrontBtn.addEventListener("click", () => {
  const obj = canvas.getActiveObject();
  if (obj) { canvas.bringToFront(obj); scheduleAutosave(); }
});
sendBackBtn.addEventListener("click", () => {
  const obj = canvas.getActiveObject();
  if (obj) { canvas.sendToBack(obj); scheduleAutosave(); }
});
duplicateBtn.addEventListener("click", () => duplicateActive());
deleteBtn.addEventListener("click", () => deleteActive());

function duplicateActive() {
  const obj = canvas.getActiveObject();
  if (!obj) return;
  obj.clone(clone => {
    clone.set({ left: obj.left + 20, top: obj.top + 20 });
    canvas.add(clone);
    canvas.setActiveObject(clone);
    canvas.renderAll();
    scheduleAutosave();
  });
}

function deleteActive() {
  const objs = canvas.getActiveObjects();
  if (!objs.length) return;
  objs.forEach(o => canvas.remove(o));
  canvas.discardActiveObject();
  canvas.renderAll();
  scheduleAutosave();
}

bgColorInput.addEventListener("input", () => {
  canvas.setBackgroundColor(bgColorInput.value, () => {
    canvas.renderAll();
    scheduleAutosave();
  });
});

// ─── Keyboard shortcuts ───
window.addEventListener("keydown", (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  const obj = canvas.getActiveObject();
  if (obj && obj.isEditing) return;

  if ((e.key === "Delete" || e.key === "Backspace")) {
    e.preventDefault();
    deleteActive();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
    e.preventDefault();
    duplicateActive();
  } else if (obj && e.key.startsWith("Arrow")) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowLeft") obj.left -= step;
    if (e.key === "ArrowRight") obj.left += step;
    if (e.key === "ArrowUp") obj.top -= step;
    if (e.key === "ArrowDown") obj.top += step;
    obj.setCoords();
    canvas.renderAll();
    scheduleAutosave();
  }
});

canvas.on("object:modified", scheduleAutosave);
canvas.on("object:added", scheduleAutosave);
canvas.on("object:removed", scheduleAutosave);

// ─── Save / Load project ───
saveProjectBtn.addEventListener("click", () => {
  captureCurrentSlide();
  const data = JSON.stringify({ slides, currentSlide }, null, 0);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bioart-canvas-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

loadProjectBtn.addEventListener("click", () => loadProjectInput.click());
loadProjectInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      slides = data.slides && data.slides.length ? data.slides : [{ json: null, bg: "#ffffff" }];
      currentSlide = 0;
      loadSlide(Math.min(data.currentSlide || 0, slides.length - 1));
    } catch (err) {
      alert("プロジェクトファイルの読み込みに失敗しました: " + err.message);
    }
  };
  reader.readAsText(file);
  loadProjectInput.value = "";
});

// ─── Export PNG (single slide or ZIP for multiple) ───
exportPngBtn.addEventListener("click", async () => {
  captureCurrentSlide();
  if (slides.length === 1) {
    const dataUrl = canvas.toDataURL({ format: "png", multiplier: 2 });
    downloadDataUrl(dataUrl, "bioart-canvas.png");
    return;
  }
  const zip = new JSZip();
  const originalIndex = currentSlide;
  for (let i = 0; i < slides.length; i++) {
    await new Promise(resolve => {
      const slide = slides[i];
      const tmp = new fabric.Canvas(null, { width: SLIDE_W, height: SLIDE_H });
      if (slide.json) {
        tmp.loadFromJSON(slide.json, () => {
          tmp.backgroundColor = slide.bg || "#ffffff";
          tmp.renderAll();
          const dataUrl = tmp.toDataURL({ format: "png", multiplier: 2 });
          zip.file(`slide-${String(i + 1).padStart(2, "0")}.png`, dataUrl.split(",")[1], { base64: true });
          resolve();
        });
      } else {
        tmp.backgroundColor = slide.bg || "#ffffff";
        tmp.renderAll();
        const dataUrl = tmp.toDataURL({ format: "png", multiplier: 2 });
        zip.file(`slide-${String(i + 1).padStart(2, "0")}.png`, dataUrl.split(",")[1], { base64: true });
        resolve();
      }
    });
  }
  loadSlide(originalIndex);
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bioart-canvas-slides.zip";
  a.click();
  URL.revokeObjectURL(url);
});

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

// ─── Autosave (localStorage) ───
let autosaveTimer = null;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    captureCurrentSlide();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ slides, currentSlide }));
    } catch (e) { /* storage full, ignore */ }
  }, 500);
}

function restoreAutosave() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    if (data.slides && data.slides.length) {
      slides = data.slides;
      currentSlide = Math.min(data.currentSlide || 0, slides.length - 1);
    }
  } catch (e) { /* ignore corrupt autosave */ }
}

// ─── Responsive fit: 内部座標は常に1280x720、表示だけウィンドウに合わせて縮小 ───
function fitCanvasToWrap() {
  const wrap = document.querySelector(".canvas-wrap");
  // clientWidth/Height はキャンバス自体のCSSサイズにも依存するため、縮小ループで
  // 0に潰れないよう最低サイズを保証しておく
  const availW = Math.max(wrap.clientWidth - 48, 200);
  const availH = Math.max(wrap.clientHeight - 48, 120);
  const scale = Math.min(availW / SLIDE_W, availH / SLIDE_H, 1) || 1;
  canvas.setZoom(scale);
  // cssOnly: true — 内部の論理座標系(オブジェクトのleft/top計算やPNG書き出し解像度)は
  // 常にSLIDE_W x SLIDE_Hのまま保ち、表示上のCSSサイズだけウィンドウに合わせて縮小する。
  // Fabric 5.3のsetDimensionsはcssOnly指定時に単位なしの数値を渡すとstyleに反映されないバグがあるため
  // 明示的に"px"を付けた文字列で渡す。
  canvas.setDimensions(
    { width: `${SLIDE_W * scale}px`, height: `${SLIDE_H * scale}px` },
    { cssOnly: true }
  );
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(fitCanvasToWrap, 100);
});

// ─── Init ───
restoreAutosave();
renderAssetGrid();
loadSlide(currentSlide);
// 初回はレイアウト確定前に呼ぶとwrapのclientWidth/Heightが正しく取れないため
// 1フレーム後に実行する
requestAnimationFrame(() => requestAnimationFrame(fitCanvasToWrap));
