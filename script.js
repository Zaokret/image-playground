const canvas = document.getElementById('canvas');
const fileInput = document.getElementById('fileInput');
const urlInput = document.getElementById('urlInput');
const urlAdd = document.getElementById('urlAdd')
const httpsRegex = /^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/[^\s]*)?$/i;

let selectedElement = null;
let offset = { x: 0, y: 0 };
let isDragging = false;

const placedImages = [];
const layoutGrid = { spacing: 10 };

canvas.addEventListener('wheel', (e) => {
  if (e.ctrlKey) {
    e.preventDefault(); // prevents zooming
  }
}, { passive: false });

fileInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;

  const promises = files.map(file => new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = ev => resolve(ev.target.result);
    reader.readAsDataURL(file);
  }));

  Promise.all(promises).then(images => layoutImages(images));
  fileInput.value = '';
});

urlAdd.addEventListener('click', () => {
if(!urlInput.value) return;

  const urls = urlInput.value.split(';')
    .map(txt => txt.trim())
    .filter(txt => txt && httpsRegex.test(txt))

  fetchImages(urls)

  urlInput.value = ''
})

function fetchImages(urls = []) {
  Promise.all(urls.map(url => fetch(url).then(res => res.blob()).then(blob =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
  })))).then(images => layoutImages(images))
}

function layoutImages(images) {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const N = images.length;
  if (!N) return;

  const temp = new Image();

  const runLayout = () => {
    const ar = temp.naturalWidth / temp.naturalHeight;

    let best = { cols: 1, rows: N, imageW: 0, imageH: 0 };
    for (let cols = 1; cols <= N; cols++) {
      const rows = Math.ceil(N / cols);

      const maxW_byCols = W / cols;
      const maxW_byRows = (H / rows) * ar;
      const imageW = Math.min(maxW_byCols, maxW_byRows);
      const imageH = imageW / ar;

      if (imageW > best.imageW) {
        best = { cols, rows, imageW, imageH };
      }
    }

    const cols = best.cols;
    const rows = best.rows;

    const baseColW = Math.floor(best.imageW);
    let remW = W - baseColW * cols;
    const colWidths = new Array(cols).fill(baseColW).map((v, i) => v + (i < remW ? 1 : 0));

    const baseRowH = Math.floor(best.imageH);
    let remH = H - baseRowH * rows;
    const rowHeights = new Array(rows).fill(baseRowH).map((v, i) => v + (i < remH ? 1 : 0));

    const xOffsets = colWidths.map((_, i) =>
      colWidths.slice(0, i).reduce((a, b) => a + b, 0)
    );
    const yOffsets = rowHeights.map((_, i) =>
      rowHeights.slice(0, i).reduce((a, b) => a + b, 0)
    );

    images.forEach((src, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = xOffsets[c];
      const y = yOffsets[r];
      const w = colWidths[c];
      const h = rowHeights[r];
      addImage(src, x, y, w, h);
    });
  };

  temp.src = images[0];

  if (temp.complete && temp.naturalWidth) {
    runLayout();
  } else {
    temp.onload = () => {
      runLayout();
      temp.onload = null
    };
  }
}

function addImage(src, x = 50, y = 50, maxW = 150, maxH = 150) {
  const wrapper = document.createElement('div');
  wrapper.className = 'image-wrapper';
  wrapper.style.left = x + 'px';
  wrapper.style.top = y + 'px';
  wrapper.style.cursor = 'grab';
  wrapper.style.zIndex = 2;

  const img = document.createElement('img');
  img.src = src;
  img.style.transformOrigin = 'center center';
  wrapper.appendChild(img);
  canvas.appendChild(wrapper);

  let scale = 1;
  let rotation = 0;

  img.onload = () => {
    const aspect = img.naturalWidth / img.naturalHeight;
    let baseWidth = maxW;
    let baseHeight = maxH;

    if (aspect >= 1) {
      baseHeight = baseWidth / aspect;
    } else {
      baseWidth = baseHeight * aspect;
    }

    wrapper.style.width = baseWidth + 'px';
    wrapper.style.height = baseHeight + 'px';
    img.style.width = '100%';
    img.style.height = '100%';

    wrapper.dataset.baseWidth = baseWidth;
    wrapper.dataset.baseHeight = baseHeight;
  };

  wrapper.addEventListener('wheel', (e) => {
    e.preventDefault();

    if (e.ctrlKey) {
      rotation += e.deltaY < 0 ? 90 : -90;
      img.style.transform = `rotate(${rotation}deg)`;
    } else if (e.altKey) {
      if (e.deltaY < 0) {
        wrapper.style.zIndex = parseInt(wrapper.style.zIndex) + 1;
      } else {
        wrapper.style.zIndex = Math.max(0, parseInt(wrapper.style.zIndex - 1));
      }
    } else {
      const baseWidth = parseFloat(wrapper.dataset.baseWidth);
      const baseHeight = parseFloat(wrapper.dataset.baseHeight);

      let newScale = scale + e.deltaY * -0.001;
      newScale = Math.min(Math.max(0.1, newScale), 5);
      scale = newScale;

      wrapper.style.width = baseWidth * scale + 'px';
      wrapper.style.height = baseHeight * scale + 'px';
    }
  });




  // Dragging
  wrapper.addEventListener('mousedown', (e) => {
    console.log(e)
    switch (e.button) {
      case 0:
        selectedElement = wrapper;
        isDragging = true;
        offset.x = e.clientX - wrapper.offsetLeft;
        offset.y = e.clientY - wrapper.offsetTop;
        wrapper.style.cursor = 'grabbing';
        e.preventDefault();
        break;
      case 1:
        e.target.offsetParent.remove()
        break;
    }
  });
}

// Move or copy image on drag
document.addEventListener('mousemove', (e) => {
  if (!isDragging || !selectedElement) return;

  // Ctrl + drag duplicates
  if (e.ctrlKey && !selectedElement.dataset.copied) {
    const img = selectedElement.querySelector('img');
    addImage(
      img.src,
      selectedElement.offsetLeft,
      selectedElement.offsetTop,
      selectedElement.clientWidth,
      selectedElement.clientHeight
    );
    selectedElement.dataset.copied = "true";
  }

  selectedElement.style.left = (e.clientX - offset.x) + 'px';
  selectedElement.style.top = (e.clientY - offset.y) + 'px';
});

// Stop dragging
document.addEventListener('mouseup', () => {
  if (selectedElement) {
    selectedElement.style.cursor = 'grab';
    delete selectedElement.dataset.copied;
  }
  isDragging = false;
  selectedElement = null;
});


