# HANDOFF — clareira-rpg
**Git:** `main` = `origin/main` = `ac06a77` (30/12/2026 23:50, "Zonas… e caminhar do herói"). Único item fora do git: este `HANDOFF.md`.
**Rodar:** Canvas 2D em JS puro; servir a pasta por HTTP e abrir `index.html`. Ordem dos scripts está no próprio HTML.
**Funcional:** cidade segura (santuário cura), farm com 3 etapas e coleira, party com 10 mobs; 3 tipos de monstro (veneno e fogo).
**Funcional:** lagos/areia, clima frio, minimapa, zoom na roda, herói m/f com passada acoplada e inércia. Regiões em `js/zones.js`.
**Pendente:** medir FPS jogando; testar em celular real; julgar a sensação do caminhar; minimapa x quadro do alvo no celular.
**Pendente:** deslize do pé na frente/costas/diagonal; árvores densas entre zonas; mobs só de lado; 3 quadros do ataque fem. cortam 2–3 px.
**Atenção:** os geradores de sprites (PNG) ficaram só na pasta temporária, fora do repositório, e podem ser apagados.
**Não quebrar:** HP, morte/respawn, recargas (Armor Crush = 2,2x dano + 2x STR, 7 s), velocidade base 170.
**Não quebrar:** teclas Q, R, E/Espaço, F; variantes masculina/feminina; layout da HUD mobile; arquitetura modular; arte própria (sem copiar outros jogos).
**Processo:** mostrar o diff resumido e parar; commit/push só quando o usuário pedir.
**Próximo passo (único):** jogar no navegador e num celular e anotar FPS e sensação do caminhar, antes de qualquer feature nova.
