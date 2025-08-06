document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const canvas = document.getElementById('simulation-canvas');
    const ctx = canvas.getContext('2d');

    const velocityPlotCanvas = document.getElementById('velocity-plot-canvas');
    const velocityPlotCtx = velocityPlotCanvas.getContext('2d');

    const accelerationPlotCanvas = document.getElementById('acceleration-plot-canvas');
    const accelerationPlotCtx = accelerationPlotCanvas.getContext('2d');

    const initialSpeedSlider = document.getElementById('initial-speed-slider');
    const initialSpeedInput = document.getElementById('initial-speed-input');
    const initialSpeedValue = document.getElementById('initial-speed-value');

    const launchAngleSlider = document.getElementById('launch-angle-slider');
    const launchAngleInput = document.getElementById('launch-angle-input');
    const launchAngleValue = document.getElementById('launch-angle-value');

    const massSlider = document.getElementById('mass-slider');
    const massInput = document.getElementById('mass-input');
    const massValue = document.getElementById('mass-value');

    const airResistanceSwitch = document.getElementById('air-resistance-switch');
    const dragCoefficientSection = document.getElementById('drag-coefficient-section');
    const dragCoefficientSlider = document.getElementById('drag-coefficient-slider');
    const dragCoefficientInput = document.getElementById('drag-coefficient-input');
    const dragCoefficientValue = document.getElementById('drag-coefficient-value');

    const recalculateButton = document.getElementById('recalculate-button');

    const timeOfFlightDisplay = document.getElementById('time-of-flight');
    const maxHeightDisplay = document.getElementById('max-height');
    const rangeDisplay = document.getElementById('range');

    // Constants for physics and canvas
    const G = 9.81; // Acceleration due to gravity (m/s^2)
    const DT = 0.01; // Time step for numerical integration (seconds)
    const GROUND_OFFSET = 20; // Pixels from bottom for ground line
    const TRAIL_LENGTH = 30; // Number of previous positions to store for the trail

    // Simulation parameters (numeric state)
    let initialSpeed = parseFloat(initialSpeedInput.value); // m/s
    let launchAngle = parseFloat(launchAngleInput.value); // degrees
    let mass = parseFloat(massInput.value); // kg
    let airResistanceEnabled = airResistanceSwitch.checked;
    let dragCoefficient = parseFloat(dragCoefficientInput.value); // kg/m (simplified constant for Fd = k * v^2)

    // Output metrics
    let timeOfFlight = 0;
    let maxHeight = 0;
    let range = 0;

    // Trajectory data for drawing and animation
    let trajectory = [];

    // Animation variables
    let animationFrameId = null;
    let animationStartTime = null;
    const animationDuration = 2000; // Milliseconds for projectile animation
    let projectileTrail = []; // Store trail points

    // Function to get CSS variable value
    function getCssVar(name) {
        return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    // Function to handle input blur for integer values
    function handleIntInputBlur(currentValue, inputValue, setter, valueDisplay, min, max) {
        const parsed = parseInt(inputValue);
        if (!isNaN(parsed) && parsed >= min && parsed <= max) {
            setter(parsed);
            valueDisplay.textContent = parsed.toString();
        } else {
            valueDisplay.textContent = currentValue.toString(); // Revert display to last valid value
            // Also revert the input field itself if it was invalid
            if (valueDisplay === initialSpeedValue) initialSpeedInput.value = currentValue.toString();
            if (valueDisplay === launchAngleValue) launchAngleInput.value = currentValue.toString();
        }
    }

    // Function to handle input blur for float values
    function handleFloatInputBlur(currentValue, inputValue, setter, valueDisplay, min, max, precision) {
        const parsed = parseFloat(inputValue);
        if (!isNaN(parsed) && parsed >= min && parsed <= max) {
            setter(parsed);
            valueDisplay.textContent = parsed.toFixed(precision);
        } else {
            valueDisplay.textContent = currentValue.toFixed(precision); // Revert display to last valid value
            // Also revert the input field itself if it was invalid
            if (valueDisplay === massValue) massInput.value = currentValue.toFixed(precision);
            if (valueDisplay === dragCoefficientValue) dragCoefficientInput.value = currentValue.toFixed(precision);
        }
    }

    // Function to calculate the entire trajectory based on current parameters
    function calculateTrajectory() {
        const angleRad = (launchAngle * Math.PI) / 180;
        let vx = initialSpeed * Math.cos(angleRad);
        let vy = initialSpeed * Math.sin(angleRad);
        let x = 0;
        let y = 0;
        let t = 0;

        const points = [{ x, y, vx, vy, ax: 0, ay: -G, t }]; // Initial acceleration is just gravity

        let currentMaxHeight = 0;
        let currentTimeOfFlight = 0;
        let currentRange = 0;

        // Simulation loop: continue until projectile hits or goes below ground
        // or a very long time has passed (to prevent infinite loops)
        while (y >= 0 || t === 0) {
            // Calculate forces
            const Fg_y = -mass * G; // Gravitational force (always downwards)
            let Fd_x = 0;
            let Fd_y = 0;

            if (airResistanceEnabled) {
                const speed = Math.sqrt(vx * vx + vy * vy);
                if (speed > 0) {
                    // Drag force Fd = dragCoefficient * speed^2
                    // Components are Fd_x = -Fd * (vx / speed) and Fd_y = -Fd * (vy / speed)
                    Fd_x = -dragCoefficient * vx * speed;
                    Fd_y = -dragCoefficient * vy * speed;
                }
            }

            // Net forces
            const Fnet_x = Fd_x;
            const Fnet_y = Fg_y + Fd_y;

            // Accelerations (a = F/m)
            const ax = Fnet_x / mass;
            const ay = Fnet_y / mass;

            // Update velocities using Euler integration
            vx += ax * DT;
            vy += ay * DT;

            // Update positions
            x += vx * DT;
            y += vy * DT;
            t += DT;

            // Store point, including accelerations
            points.push({ x, y, vx, vy, ax, ay, t });

            // Update maximum height
            if (y > currentMaxHeight) {
                currentMaxHeight = y;
            }

            // Check if projectile has hit or gone below ground for the first time
            if (y < 0 && currentTimeOfFlight === 0) {
                // Interpolate to find more precise time and range when y=0
                const prevPoint = points[points.length - 2];
                const currentPoint = points[points.length - 1];

                if (prevPoint && currentPoint) {
                    const t_prev = prevPoint.t;
                    const y_prev = prevPoint.y;
                    const x_prev = prevPoint.x;

                    const t_curr = currentPoint.t;
                    const y_curr = currentPoint.y;
                    const x_curr = currentPoint.x;

                    // Linear interpolation factor for when y crosses zero
                    const interpolationFactor = -y_prev / (y_curr - y_prev);
                    currentTimeOfFlight = t_prev + (t_curr - t_prev) * interpolationFactor;
                    currentRange = x_prev + (x_curr - x_prev) * interpolationFactor;
                } else {
                    // Fallback to approximation if interpolation not possible
                    currentTimeOfFlight = t;
                    currentRange = x;
                }
            }

            // Safety break for very long trajectories (e.g., perfectly horizontal with no drag)
            if (t > 1000) break;
        }

        // Final adjustments for metrics if projectile never hit ground (e.g., vertical launch)
        if (currentTimeOfFlight === 0) {
            currentTimeOfFlight = t;
            currentRange = x;
        }

        trajectory = points;
        timeOfFlight = currentTimeOfFlight;
        maxHeight = currentMaxHeight;
        range = currentRange;

        // Update output metrics display
        timeOfFlightDisplay.textContent = `${timeOfFlight.toFixed(2)} s`;
        maxHeightDisplay.textContent = `${maxHeight.toFixed(2)} m`;
        rangeDisplay.textContent = `${range.toFixed(2)} m`;

        // Restart animation
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
        }
        animationStartTime = null;
        projectileTrail = [];
        if (trajectory.length > 1) {
            animationFrameId = requestAnimationFrame(animateAndDraw);
        }

        // Draw the plots
        drawVelocityPlot(trajectory);
        drawAccelerationPlot(trajectory);
    }

    // Animation and drawing logic for the main canvas
    function animateAndDraw(timestamp) {
        if (!animationStartTime) {
            animationStartTime = timestamp;
        }

        const elapsed = timestamp - animationStartTime;
        const progress = Math.min(elapsed / animationDuration, 1); // Animation progress from 0 to 1

        ctx.clearRect(0, 0, canvas.width, canvas.height); // Clear canvas for redraw

        // Determine scaling factors for simulation coordinates to canvas pixels
        // Add padding and ensure minimum scale for visibility
        const maxSimX = Math.max(range, 100) * 1.1;
        const maxSimY = Math.max(maxHeight, 50) * 1.1;

        const scaleX = canvas.width / maxSimX;
        const scaleY = (canvas.height - GROUND_OFFSET) / maxSimY;

        // Draw ground line
        ctx.beginPath();
        ctx.moveTo(0, canvas.height - GROUND_OFFSET);
        ctx.lineTo(canvas.width, canvas.height - GROUND_OFFSET);
        ctx.strokeStyle = getCssVar('--sim-ground');
        ctx.lineWidth = 8; // Thicker ground line
        ctx.stroke();

        // Draw trajectory path
        ctx.beginPath();
        ctx.strokeStyle = getCssVar('--sim-trail');
        ctx.lineWidth = 4;
        trajectory.forEach((point, index) => {
            const drawX = point.x * scaleX;
            const drawY = canvas.height - GROUND_OFFSET - point.y * scaleY; // Invert Y-axis for canvas
            if (index === 0) {
                ctx.moveTo(drawX, drawY);
            } else {
                ctx.lineTo(drawX, drawY);
            }
        });
        ctx.stroke();

        // Draw projectile dot at current animation progress
        if (trajectory.length > 0) {
            const index = Math.floor(progress * (trajectory.length - 1));
            const currentPoint = trajectory[index];

            if (currentPoint) {
                const drawX = currentPoint.x * scaleX;
                const drawY = canvas.height - GROUND_OFFSET - currentPoint.y * scaleY;

                // Add current point to trail
                projectileTrail.push({ x: drawX, y: drawY });
                if (projectileTrail.length > TRAIL_LENGTH) {
                    projectileTrail.shift(); // Remove oldest point
                }

                // Draw projectile trail
                for (let i = 0; i < projectileTrail.length; i++) {
                    const trailPoint = projectileTrail[i];
                    const opacity = (i / TRAIL_LENGTH) * 0.8; // Fade out older points
                    const radius = 3 + (i / TRAIL_LENGTH) * 2; // Smaller at tail, larger at head

                    ctx.beginPath();
                    ctx.arc(trailPoint.x, trailPoint.y, radius, 0, Math.PI * 2);
                    // Convert hex to rgba for opacity
                    const trailColorHex = getCssVar('--sim-trail');
                    const r = parseInt(trailColorHex.slice(1, 3), 16);
                    const g = parseInt(trailColorHex.slice(3, 5), 16);
                    const b = parseInt(trailColorHex.slice(5, 7), 16);
                    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${opacity})`;
                    ctx.fill();
                    ctx.closePath();
                }

                // Draw main projectile dot (larger and more vibrant)
                ctx.beginPath();
                ctx.arc(drawX, drawY, 8, 0, Math.PI * 2); // Projectile dot (radius 8 pixels)
                ctx.fillStyle = getCssVar('--sim-projectile');
                ctx.shadowColor = getCssVar('--primary-blue'); // Glow color
                ctx.shadowBlur = 10;
                ctx.fill();
                ctx.closePath();
                ctx.shadowBlur = 0; // Reset shadow
            }
        }

        // Continue animation if not finished
        if (progress < 1) {
            animationFrameId = requestAnimationFrame(animateAndDraw);
        } else {
            animationFrameId = null; // Animation finished
            animationStartTime = null; // Reset for next run
            projectileTrail = []; // Clear trail when animation finishes
        }
    }

    // Helper function to draw a tooltip on a canvas
    function drawTooltip(ctx, x, y, content, backgroundColor, textColor) {
        const PADDING = 5;
        const FONT_SIZE = 12;
        ctx.font = `${FONT_SIZE}px Arial`;
        const lines = content.split('\n');
        let maxWidth = 0;
        lines.forEach(line => {
            maxWidth = Math.max(maxWidth, ctx.measureText(line).width);
        });

        const boxWidth = maxWidth + 2 * PADDING;
        const boxHeight = lines.length * FONT_SIZE + (lines.length - 1) * 2 + 2 * PADDING; // 2px line spacing

        // Ensure tooltip stays within canvas bounds
        let tooltipX = x + 10; // Offset from mouse
        let tooltipY = y + 10;
        if (tooltipX + boxWidth > ctx.canvas.width) {
            tooltipX = x - boxWidth - 10;
        }
        if (tooltipY + boxHeight > ctx.canvas.height) {
            tooltipY = y - boxHeight - 10;
        }

        ctx.fillStyle = backgroundColor;
        ctx.strokeStyle = getCssVar('--border-medium');
        ctx.lineWidth = 2;
        ctx.fillRect(tooltipX, tooltipY, boxWidth, boxHeight);
        ctx.strokeRect(tooltipX, tooltipY, boxWidth, boxHeight);

        ctx.fillStyle = textColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        lines.forEach((line, i) => {
            ctx.fillText(line, tooltipX + PADDING, tooltipY + PADDING + i * (FONT_SIZE + 2));
        });
    }

    // Function to draw a generic plot on a given canvas context
    function drawPlot(plotCtx, data, xKey, yKeys, yLabels, title, xAxisLabel, yAxisLabel, hoverInfo = null) {
        const PLOT_WIDTH = plotCtx.canvas.width;
        const PLOT_HEIGHT = plotCtx.canvas.height;
        const PADDING = 40; // Padding for axes and labels

        plotCtx.clearRect(0, 0, PLOT_WIDTH, PLOT_HEIGHT);
        plotCtx.font = '12px Arial';
        plotCtx.fillStyle = getCssVar('--foreground');
        plotCtx.strokeStyle = getCssVar('--sim-grid');
        plotCtx.lineWidth = 1;

        if (data.length === 0) {
            plotCtx.fillText('No data to display', PLOT_WIDTH / 2 - 50, PLOT_HEIGHT / 2);
            return;
        }

        // Find max values for scaling
        const maxTime = data[data.length - 1][xKey];
        let maxYValue = 0;
        yKeys.forEach(key => {
            data.forEach(point => {
                maxYValue = Math.max(maxYValue, Math.abs(point[key]));
            });
        });
        // Add a small buffer to max Y value for better visualization
        maxYValue *= 1.1;

        const xScale = (PLOT_WIDTH - 2 * PADDING) / maxTime;
        const yScale = (PLOT_HEIGHT - 2 * PADDING) / (2 * maxYValue); // Scale for values that can be positive or negative

        // Draw grid lines (CartesianGrid)
        plotCtx.beginPath();
        plotCtx.setLineDash([3, 3]); // strokeDasharray="3 3"
        plotCtx.strokeStyle = getCssVar('--sim-grid');

        // Horizontal grid lines
        const numHorizontalLines = 5;
        for (let i = 0; i <= numHorizontalLines; i++) {
            const y = PADDING + (PLOT_HEIGHT - 2 * PADDING) * (i / numHorizontalLines);
            plotCtx.moveTo(PADDING, y);
            plotCtx.lineTo(PLOT_WIDTH - PADDING, y);
        }
        // Vertical grid lines
        const numVerticalLines = 5;
        for (let i = 0; i <= numVerticalLines; i++) {
            const x = PADDING + (PLOT_WIDTH - 2 * PADDING) * (i / numVerticalLines);
            plotCtx.moveTo(x, PADDING);
            plotCtx.lineTo(x, PLOT_HEIGHT - PADDING);
        }
        plotCtx.stroke();
        plotCtx.setLineDash([]); // Reset line dash

        // Draw axes
        plotCtx.strokeStyle = getCssVar('--border-medium'); // Darker border for axes
        plotCtx.lineWidth = 2;
        plotCtx.beginPath();
        // X-axis
        plotCtx.moveTo(PADDING, PLOT_HEIGHT / 2); // Center Y-axis for values that can be negative
        plotCtx.lineTo(PLOT_WIDTH - PADDING, PLOT_HEIGHT / 2);
        // Y-axis
        plotCtx.moveTo(PADDING, PADDING);
        plotCtx.lineTo(PADDING, PLOT_HEIGHT - PADDING);
        plotCtx.stroke();
        plotCtx.lineWidth = 1; // Reset line width

        // Draw axis labels
        plotCtx.fillStyle = getCssVar('--foreground');
        plotCtx.textAlign = 'center';
        plotCtx.fillText(xAxisLabel, PLOT_WIDTH / 2, PLOT_HEIGHT - PADDING / 2);
        plotCtx.save();
        plotCtx.translate(PADDING / 2, PLOT_HEIGHT / 2);
        plotCtx.rotate(-Math.PI / 2);
        plotCtx.fillText(yAxisLabel, 0, 0);
        plotCtx.restore();

        // Draw Y-axis ticks and labels
        plotCtx.textAlign = 'right';
        plotCtx.textBaseline = 'middle';
        for (let i = -numHorizontalLines / 2; i <= numHorizontalLines / 2; i++) {
            const value = (i * (2 * maxYValue / numHorizontalLines)).toFixed(1);
            const y = PLOT_HEIGHT / 2 - (value * yScale);
            plotCtx.fillText(value, PADDING - 5, y);
        }

        // Draw X-axis ticks and labels
        plotCtx.textAlign = 'center';
        plotCtx.textBaseline = 'top';
        for (let i = 0; i <= numVerticalLines; i++) {
            const value = (i * (maxTime / numVerticalLines)).toFixed(1);
            const x = PADDING + (PLOT_WIDTH - 2 * PADDING) * (i / numVerticalLines);
            plotCtx.fillText(value, x, PLOT_HEIGHT / 2 + 5);
        }

        // Draw data lines
        yKeys.forEach((key, i) => {
            plotCtx.beginPath();
            plotCtx.strokeStyle = (i === 0) ? getCssVar('--sim-line-1') : getCssVar('--sim-line-2'); // Use specific colors
            plotCtx.lineWidth = 2;

            data.forEach((point, index) => {
                const x = PADDING + point[xKey] * xScale;
                const y = PLOT_HEIGHT / 2 - point[key] * yScale; // Invert Y for canvas, center at PLOT_HEIGHT/2

                if (index === 0) {
                    plotCtx.moveTo(x, y);
                } else {
                    plotCtx.lineTo(x, y);
                }
            });
            plotCtx.stroke();

            // Draw legend (simple text)
            plotCtx.fillStyle = plotCtx.strokeStyle; // Use line color for legend text
            plotCtx.textAlign = 'left';
            plotCtx.fillText(yLabels[i], PLOT_WIDTH - PADDING + 10, PADDING + 15 * i);
        });

        // Draw title
        plotCtx.fillStyle = getCssVar('--foreground');
        plotCtx.textAlign = 'center';
        plotCtx.font = '16px Arial bold';
        plotCtx.fillText(title, PLOT_WIDTH / 2, PADDING / 2 + 5);

        // Draw hover info if provided
        if (hoverInfo && hoverInfo.point) {
            const hoveredPoint = hoverInfo.point;
            // Highlight hovered points
            yKeys.forEach((key, i) => {
                const drawX = PADDING + hoveredPoint[xKey] * xScale;
                const drawY = PLOT_HEIGHT / 2 - hoveredPoint[key] * yScale;
                plotCtx.beginPath();
                plotCtx.arc(drawX, drawY, 5, 0, Math.PI * 2); // Highlight circle
                plotCtx.fillStyle = (i === 0) ? getCssVar('--sim-line-1') : getCssVar('--sim-line-2');
                plotCtx.fill();
                plotCtx.strokeStyle = getCssVar('--background-card'); // White border for highlight
                plotCtx.lineWidth = 2;
                plotCtx.stroke();
            });

            // Draw tooltip
            drawTooltip(
                plotCtx,
                hoverInfo.mouseX,
                hoverInfo.mouseY,
                hoverInfo.content,
                'rgba(255, 255, 255, 0.9)', // Background
                getCssVar('--foreground') // Text color
            );
        }
    }

    function drawVelocityPlot(data, hoverInfo = null) {
        drawPlot(
            velocityPlotCtx,
            data,
            't',
            ['vx', 'vy'],
            ['Velocity X', 'Velocity Y'],
            'Velocity vs. Time',
            'Time (s)',
            'Velocity (m/s)',
            hoverInfo
        );
    }

    function drawAccelerationPlot(data, hoverInfo = null) {
        drawPlot(
            accelerationPlotCtx,
            data,
            't',
            ['ax', 'ay'],
            ['Acceleration X', 'Acceleration Y'],
            'Acceleration vs. Time',
            'Acceleration (m/s²)',
            'Acceleration (m/s²)',
            hoverInfo
        );
    }

    // Generic hover handler for plots
    function handlePlotHover(e, canvasElement, plotDrawingFunction, data, xKey, yKeys, yLabels, title, xAxisLabel, yAxisLabel) {
        const rect = canvasElement.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const PLOT_WIDTH = canvasElement.width;
        const PLOT_HEIGHT = canvasElement.height;
        const PADDING = 40;

        if (data.length === 0) return;

        const maxTime = data[data.length - 1][xKey];
        const xScale = (PLOT_WIDTH - 2 * PADDING) / maxTime;

        // Convert mouseX to time (t)
        const hoveredT = (mouseX - PADDING) / xScale;

        // Find the closest point in trajectory data
        let closestPoint = null;
        let minDiff = Infinity;
        for (const point of data) {
            const diff = Math.abs(point[xKey] - hoveredT);
            if (diff < minDiff) {
                minDiff = diff;
                closestPoint = point;
            }
        }

        if (closestPoint) {
            let tooltipContent = `Time: ${closestPoint.t.toFixed(2)}s`;
            yKeys.forEach((key, i) => {
                tooltipContent += `\n${yLabels[i]}: ${closestPoint[key].toFixed(2)}`;
            });

            plotDrawingFunction(data, {
                mouseX,
                mouseY,
                content: tooltipContent,
                point: closestPoint,
            });
        }
    }

    function handlePlotMouseOut(e, canvasElement, plotDrawingFunction, data, xKey, yKeys, yLabels, title, xAxisLabel, yAxisLabel) {
        plotDrawingFunction(data); // Redraw without hover info
    }

    // Function to resize a canvas to its container's dimensions
    function resizeCanvas(canvasElement, containerId) {
        const container = document.getElementById(containerId);
        if (container) {
            canvasElement.width = container.clientWidth;
            canvasElement.height = container.clientHeight;
        }
    }

    // Event Listeners
    initialSpeedSlider.addEventListener('input', (e) => {
        initialSpeed = parseFloat(e.target.value);
        initialSpeedInput.value = e.target.value;
        initialSpeedValue.textContent = e.target.value;
    });
    initialSpeedInput.addEventListener('blur', (e) => {
        handleIntInputBlur(initialSpeed, e.target.value, (val) => initialSpeed = val, initialSpeedValue, 1, 5000);
    });

    launchAngleSlider.addEventListener('input', (e) => {
        launchAngle = parseFloat(e.target.value);
        launchAngleInput.value = e.target.value;
        launchAngleValue.textContent = e.target.value;
    });
    launchAngleInput.addEventListener('blur', (e) => {
        handleIntInputBlur(launchAngle, e.target.value, (val) => launchAngle = val, launchAngleValue, 0, 90);
    });

    massSlider.addEventListener('input', (e) => {
        mass = parseFloat(e.target.value);
        massInput.value = mass.toFixed(2);
        massValue.textContent = mass.toFixed(2);
    });
    massInput.addEventListener('blur', (e) => {
        handleFloatInputBlur(mass, e.target.value, (val) => mass = val, massValue, 0.1, 5000, 2);
    });

    airResistanceSwitch.addEventListener('change', (e) => {
        airResistanceEnabled = e.target.checked;
        dragCoefficientSection.style.display = airResistanceEnabled ? 'block' : 'none';
    });

    dragCoefficientSlider.addEventListener('input', (e) => {
        dragCoefficient = parseFloat(e.target.value);
        dragCoefficientInput.value = dragCoefficient.toFixed(3);
        dragCoefficientValue.textContent = dragCoefficient.toFixed(3);
    });
    dragCoefficientInput.addEventListener('blur', (e) => {
        handleFloatInputBlur(dragCoefficient, e.target.value, (val) => dragCoefficient = val, dragCoefficientValue, 0.001, 0.1, 3);
    });

    recalculateButton.addEventListener('click', calculateTrajectory);

    // Add event listeners for plot canvases
    velocityPlotCanvas.addEventListener('mousemove', (e) => handlePlotHover(e, velocityPlotCanvas, drawVelocityPlot, trajectory, 't', ['vx', 'vy'], ['Velocity X', 'Velocity Y'], 'Velocity vs. Time', 'Time (s)', 'Velocity (m/s)'));
    velocityPlotCanvas.addEventListener('mouseout', (e) => handlePlotMouseOut(e, velocityPlotCanvas, drawVelocityPlot, trajectory, 't', ['vx', 'vy'], ['Velocity X', 'Velocity Y'], 'Velocity vs. Time', 'Time (s)', 'Velocity (m/s)'));

    accelerationPlotCanvas.addEventListener('mousemove', (e) => handlePlotHover(e, accelerationPlotCanvas, drawAccelerationPlot, trajectory, 't', ['ax', 'ay'], ['Acceleration X', 'Acceleration Y'], 'Acceleration vs. Time', 'Acceleration (m/s²)', 'Acceleration (m/s²)'));
    accelerationPlotCanvas.addEventListener('mouseout', (e) => handlePlotMouseOut(e, accelerationPlotCanvas, drawAccelerationPlot, trajectory, 't', ['ax', 'ay'], ['Acceleration X', 'Acceleration Y'], 'Acceleration vs. Time', 'Acceleration (m/s²)', 'Acceleration (m/s²)'));

    // Initial canvas resizing and calculation
    resizeCanvas(canvas, 'simulation-canvas-container');
    resizeCanvas(velocityPlotCanvas, 'velocity-plot-canvas-container');
    resizeCanvas(accelerationPlotCanvas, 'acceleration-plot-canvas-container');
    calculateTrajectory();

    // Resize canvases on window resize
    window.addEventListener('resize', () => {
        resizeCanvas(canvas, 'simulation-canvas-container');
        resizeCanvas(velocityPlotCanvas, 'velocity-plot-canvas-container');
        resizeCanvas(accelerationPlotCanvas, 'acceleration-plot-canvas-container');
        calculateTrajectory(); // Recalculate and redraw plots on resize
    });
});
