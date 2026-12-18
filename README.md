# MOTIVA FACTORY — 3D-симулятор завода (Three.js + React + TypeScript)

Запуск: `npm install && npm run dev` (разработка) или `npm run build` → `dist/index.html` (один файл, открывается в браузере).

Структура `src/game`: Game (цикл, рендер, режимы), Player (+Input, CameraRig), World (цех, свет, зоны, ворота, платформа, ящики),
Factory (сетка построек), ConveyorSystem (конвейеры, разветвители, станции, манипуляторы, InstancedMesh-рендер),
Machines (10 станков, состояния, рецепты, улучшения), Employees (NPC, A*), Economy, Inventory, Research, Missions (цели, достижения, заказы),
Interaction, Build, Audio (Web Audio, процедурный звук), SaveSystem (LocalStorage), data (баланс).
UI (`src/ui`): главное меню, HUD, планшет (9 вкладок), панель объекта, пауза, настройки.

Управление: WASD, мышь, Shift, Space, E (действие), F (панель), Tab (планшет), Esc (пауза), B (стройка: ЛКМ/ПКМ/R/колесо), G, F5.
