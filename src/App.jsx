import React, { useState, useRef } from "react";

export default function App() {
  const [items, setItems] = useState([]);
  const [scale, setScale] = useState(1);
  const [view, setView] = useState("sideBySide");
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);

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

        // Crop image
        const croppedData = ctx.getImageData(minX, minY, croppedWidth, croppedHeight);
        canvas.width = croppedWidth;
        canvas.height = croppedHeight;
        ctx.putImageData(croppedData, 0, 0);
        const croppedSrc = canvas.toDataURL();

        // Calculate missing dimension proportionally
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
          id: Date.now(),
        };
        setItems((prev) => [...prev, newItem]);
        e.target.reset();
      };
    };
    reader.readAsDataURL(file);
  };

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
            onChange={(e) => setScale(e.target.value)}
          />

          <h3>Comparison View</h3>
          <button onClick={() => setView("sideBySide")}>Side by Side</button>
          <button onClick={() => setView("stacked")}>Stacked</button>

          <div style={{
            display: "flex",
            flexDirection: view === "sideBySide" ? "row" : "absolute",
            position: "relative",
            marginTop: 20,
            height: 400,
            border: "1px solid #ccc",
          }}>
            {items.map((item) => (
              <img
                key={item.id}
                src={item.src}
                alt="item"
                style={{
                  width: item.width ? `${item.width * scale}px` : `${100 * scale}px`,
                  height: item.height ? `${item.height * scale}px` : "auto",
                  position: view === "stacked" ? "absolute" : "relative",
                  top: view === "stacked" ? 0 : "auto",
                  left: view === "stacked" ? 0 : "auto",
                  opacity: view === "stacked" ? 0.6 : 1,
                  marginRight: view === "sideBySide" ? 10 : 0,
                }}
              />
            ))}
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
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
