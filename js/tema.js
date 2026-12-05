/* Tema escolhido (claro ou escuro) aplicado antes de desenhar a página, para não piscar */
try{var t=localStorage.getItem("guarda-tema");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}
