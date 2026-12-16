import {createApp} from "vue";
import {createPinia} from "pinia";
import PrimeVue from "primevue/config";
import App from "./App.vue";
import {WtPylonSolverPreset} from "./theme";
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/primevue.css";

createApp(App)
  .use(createPinia())
  .use(PrimeVue, {
    theme: {
      preset: WtPylonSolverPreset,
      options: {
        darkModeSelector: false,
      },
    },
  })
  .mount("#app");
