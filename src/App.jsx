import React, { useState, useRef, useEffect } from "react";

export default function App() {
  const [items, setItems] = useState([]);
  const [scale, setScale] = useState(1);
  const [view, setView] = useState("sideBySide");
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [dragging, setDragging] = useState(null); // { id, startX, startY, origX, origY }

  const containerSize = 600; // square container

  // Calculate effective scale for side-by-side
  let effectiveScale = scale;

  if (view === "sideBySide" && items.length > 0) {
    const totalItemWidth = items.reduce((sum, item) => {
      const w = item.rotated ? item.height : item.width;
      return sum + w;
    }, 0);

    const totalWidthWithMargin = totalItemWidth * scale + (items.length - 1) * 5; // 5px margin

    if (totalWidthWithMargin > containerSize) {
      effectiveScale = (containerSize - (items.length - 1) * 5) / totalItemWidth;
    }
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const handleUpload = (e) => {
    e.preventDefault();
    const file = fileInputRef.current?.files[0];
    if (!file) return alert("Please select a file!");

    const widthInput = parseFloat(e.target.width.value) || null;
    const heightInput = parseFloat(e.target.height.value) || null;
    const thickness = parseFloat(e.target.thickness.value) || null;
    const weight = parseFloat(e.target.weight.value) || null;
    const viewValue = e.target.view.value || "front";

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.src = ev.target.result;
      img.onload = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);

        // Detect non-transparent bounds
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        let minX = canvas.width, maxX = 0, minY = canvas.height, maxY = 0;
        for (let y = 0; y < canvas.height; y++) {
          for (let x = 0; x < canvas.width; x++) {
            const i = (y * canvas.width + x) * 4;
            if (data[i + 3] > 0) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        const croppedWidth = maxX - minX;
        const croppedHeight = maxY - minY;

        const croppedData = ctx.getImageData(minX, minY, croppedWidth, croppedHeight);
        canvas.width = croppedWidth;
        canvas.height = croppedHeight;
        ctx.putImageData(croppedData, 0, 0);
        const croppedSrc = canvas.toDataURL();

        let finalWidth = widthInput;
        let finalHeight = heightInput;
        if (widthInput && !heightInput) finalHeight = (widthInput * croppedHeight) / croppedWidth;
        if (!widthInput && heightInput) finalWidth = (heightInput * croppedWidth) / croppedHeight;

        const newItem = {
          src: croppedSrc,
          width: finalWidth,
          height: finalHeight,
          thickness,
          weight,
          view: viewValue,
          rotated: false, // track rotation state
          rotatedSrc: null, // store a cropped+rotated dataURL when generated
          x: null,
          y: null,
          id: Date.now(),
        };
        setItems((prev) => [...prev, newItem]);
        e.target.reset();
      };
    };
    reader.readAsDataURL(file);
  };

  const removeItem = (id) => {
    setItems(items.filter((item) => item.id !== id));
  };

  const bringToFront = (id) => {
    setItems((prev) => {
      const it = prev.find((p) => p.id === id);
      if (!it) return prev;
      return [...prev.filter((p) => p.id !== id), it];
    });
  };
  
  const rotateItem = (id) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;

        // if currently rotated -> just turn rotation off
        if (item.rotated) {
          return { ...item, rotated: false };
        }

        // if we already generated a rotated (cropped) image, enable it
        if (item.rotatedSrc) {
          return { ...item, rotated: true };
        }

        // generate a rotated version of the cropped image and save as rotatedSrc
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          const canvas = document.createElement("canvas");
          // swap dimensions for 90deg rotation
          canvas.width = img.height;
          canvas.height = img.width;
          const ctx = canvas.getContext("2d");
          // rotate 90deg clockwise around center
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(img, -img.width / 2, -img.height / 2);
          const rotatedData = canvas.toDataURL();
          // update the item with rotatedSrc and mark rotated=true
          setItems((prev2) =>
            prev2.map((it) => (it.id === id ? { ...it, rotatedSrc: rotatedData, rotated: true } : it))
          );
        };
        img.src = item.src;

        // keep item as-is for now; rotatedSrc will be set asynchronously
        return item;
      })
    );
  };

  // pointer handlers for dragging
  const onPointerDown = (e, item, defaultLeft, defaultTop) => {
    // don't start drag when clicking controls (buttons)
    if (e.target.closest && e.target.closest("button")) return;
    // prevent browser image-drag / selection
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {}
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = item.x != null ? item.x : defaultLeft;
    const origY = item.y != null ? item.y : defaultTop;
    setDragging({ id: item.id, startX, startY, origX, origY, pointerId: e.pointerId });
  };

  // Handle pointermove/up on window while dragging to ensure full axis movement
  useEffect(() => {
    if (!dragging) return;

    const onMove = (e) => {
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== dragging.id) return it;

          const deltaX = e.clientX - dragging.startX;
          const deltaY = e.clientY - dragging.startY;

          const displayWidth = (it.rotated ? it.height : it.width) * effectiveScale;
          const displayHeight = (it.rotated ? it.width : it.height) * effectiveScale;

          const maxX = containerSize - displayWidth;
          const maxY = containerSize - displayHeight;

          return {
            ...it,
            x: clamp(dragging.origX + deltaX, 0, maxX),
            y: clamp(dragging.origY + deltaY, 0, maxY),
          };
        })
      );
    };

    const onUp = () => {
      setDragging(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, effectiveScale]);

  return (
    <div style={{ padding: 20 }}>
      <h2>SizeViz MVP</h2>

      <form onSubmit={handleUpload}>
        <input type="file" accept="image/png" ref={fileInputRef} required /><br /><br />
        Width (cm): <input type="number" name="width" step="any" /><br />
        Height (cm): <input type="number" name="height" step="any" /><br />
        Thickness (optional, cm): <input type="number" name="thickness" step="any" /><br />
        Weight (optional, kg): <input type="number" name="weight" step="any" /><br />
        View:
        <select name="view">
          <option value="front">Front</option>
          <option value="side">Side</option>
        </select><br /><br />
        <button type="submit">Upload Item</button>
      </form>

      <canvas ref={canvasRef} style={{ display: "none" }} />

      {items.length > 0 && (
        <>
          <h3>Scale Items</h3>
          <input
            type="range"
            min="1"
            max="30"
            step="0.1"
            value={scale}
            onChange={(e) => setScale(parseFloat(e.target.value))}
          />

          <h3>Comparison View</h3>
          <button onClick={() => setView("sideBySide")}>Side by Side</button>
          <button onClick={() => setView("stacked")}>Stacked</button>

          <div ref={containerRef} style={{
              position: "relative",
              marginTop: 20,
              height: containerSize,
              border: "1px solid #ccc",
              overflow: "hidden",
            }}>
            {items.map((item, idx) => {
              const displayWidth = (item.rotated ? item.height : item.width) * effectiveScale;
              const displayHeight = (item.rotated ? item.width : item.height) * effectiveScale;
 
             // default positions (when not yet dragged)
             const defaultLeft = item.x != null
               ? item.x
               : (view === "sideBySide"
                   ? items.slice(0, idx).reduce((sum, it) => sum + ((it.rotated ? it.height : it.width) * effectiveScale) + 5, 0)
                   : (containerSize - displayWidth) / 2);
             const defaultTop = item.y != null
               ? item.y
               : (view === "sideBySide" ? 0 : (containerSize - displayHeight) / 2);
 
               return (
                 <div
                  key={item.id}
                  onPointerDown={(e) => onPointerDown(e, item, defaultLeft, defaultTop)}
                  style={{
                    width: displayWidth,
                    height: displayHeight,
                    position: "absolute",
                    left: item.x != null ? item.x : defaultLeft,
                    top: item.y != null ? item.y : defaultTop,
                    marginRight: view === "sideBySide" ? 5 : 0,
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    overflow: "hidden", // clip rotated image to its container
                    touchAction: "none", // allow pointer events for touch
                    cursor: dragging && dragging.id === item.id ? "grabbing" : "grab",
                  }}
                >
                   <img
                     src={item.rotated ? (item.rotatedSrc || item.src) : item.src}
                     alt="item"
                     draggable={false}
                     onDragStart={(ev) => ev.preventDefault()}
                     style={{
                       width: "100%",
                       height: "100%",
                       objectFit: "contain",
                       display: "block",
                       userSelect: "none",
                       WebkitUserDrag: "none",
                       transform: item.rotated && !item.rotatedSrc ? "rotate(90deg)" : "none",
                       transformOrigin: "center center",
                       opacity: view === "stacked" ? 0.6 : 1,
                     }}
                   />
                   <div style={{ position: "absolute", bottom: 0, left: 0, display: "flex", gap: 5 }}>
                     <div style={{ display: "flex", gap: 6 }}>
                       <button onClick={(e) => { e.stopPropagation(); rotateItem(item.id); }}>Rotate</button>
                       <button onClick={(e) => { e.stopPropagation(); bringToFront(item.id); }}>Front</button>
                     </div>
                     <div style={{ marginLeft: "auto" }}>
                       <button onClick={(e) => { e.stopPropagation(); removeItem(item.id); }}>X</button>
                     </div>
                   </div>
                 </div>
               );
             })}
 
           </div>


          <h3>Item Comparison Table</h3>
          <table border="1" cellPadding="5" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th>#</th>
                <th>View</th>
                <th>Width (cm)</th>
                <th>Height (cm)</th>
                <th>Thickness (cm)</th>
                <th>Weight (kg)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td>{idx + 1}</td>
                  <td>{item.view}</td>
                  <td>{item.width?.toFixed(2) || "-"}</td>
                  <td>{item.height?.toFixed(2) || "-"}</td>
                  <td>{item.thickness?.toFixed(2) || "-"}</td>
                  <td>{item.weight?.toFixed(2) || "-"}</td>
                  <td>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <button onClick={() => rotateItem(item.id)}>Rotate</button>
                        <button onClick={() => bringToFront(item.id)} style={{ marginLeft: 5 }}>Front</button>
                      </div>
                      <button onClick={() => removeItem(item.id)}>X</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
