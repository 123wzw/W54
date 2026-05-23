import { createRouter, createWebHistory } from 'vue-router'
import Editor from '../views/Editor.vue'
import Viewer from '../views/Viewer.vue'

const routes = [
  {
    path: '/',
    name: 'Editor',
    component: Editor
  },
  {
    path: '/view/:cid',
    name: 'Viewer',
    component: Viewer
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router
