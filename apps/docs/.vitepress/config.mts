import { defineConfig } from 'vitepress'

/**
 * GitHub Pages 的项目站点部署在 `https://<user>.github.io/<repo>/` 下，
 * 因此 base 必须与仓库名一致。仓库改名时这里要同步。
 */
const base = '/vite-plugin-auto-router/'

const zhSidebar = [
  {
    text: '指南',
    items: [
      { text: '快速开始', link: '/guide/getting-started' },
      { text: '页面与目录', link: '/guide/pages' },
      { text: '路由分组', link: '/guide/route-groups' },
      { text: '目录布局', link: '/guide/layouts' },
      { text: 'React 项目', link: '/guide/react' },
      { text: 'Vue 项目', link: '/guide/vue' },
      { text: '类型安全导航', link: '/guide/typed-navigation' }
    ]
  },
  {
    text: '配置参考',
    items: [
      { text: '插件选项', link: '/reference/options' },
      { text: '虚拟模块与类型注入', link: '/reference/virtual-modules' },
      { text: '页面配置', link: '/reference/page-config' },
      { text: 'preset 元信息输出', link: '/reference/preset' }
    ]
  },
  {
    text: '迁移',
    items: [
      { text: '版本迁移', link: '/migration/' },
      { text: '更新日志', link: '/changelog' }
    ]
  }
]

const enSidebar = [
  {
    text: 'Guide',
    items: [
      { text: 'Getting Started', link: '/en/guide/getting-started' },
      { text: 'Pages and Directories', link: '/en/guide/pages' },
      { text: 'Route Groups', link: '/en/guide/route-groups' },
      { text: 'Directory Layouts', link: '/en/guide/layouts' },
      { text: 'React Projects', link: '/en/guide/react' },
      { text: 'Vue Projects', link: '/en/guide/vue' },
      { text: 'Typed Navigation', link: '/en/guide/typed-navigation' }
    ]
  },
  {
    text: 'Reference',
    items: [
      { text: 'Plugin Options', link: '/en/reference/options' },
      { text: 'Virtual Modules', link: '/en/reference/virtual-modules' },
      { text: 'Page Config', link: '/en/reference/page-config' },
      { text: 'preset Output', link: '/en/reference/preset' }
    ]
  },
  {
    text: 'Migration',
    items: [
      { text: 'Version Migration', link: '/en/migration/' },
      { text: 'Changelog', link: '/en/changelog' }
    ]
  }
]

export default defineConfig({
  base,
  title: 'ono auto router',
  description:
    'A Vite plugin that generates React and Vue routes from your file system',
  cleanUrls: false,
  lastUpdated: true,
  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      themeConfig: {
        nav: [
          { text: '指南', link: '/guide/getting-started' },
          { text: '配置参考', link: '/reference/options' },
          { text: '迁移', link: '/migration/' },
          { text: '更新日志', link: '/changelog' }
        ],
        sidebar: zhSidebar,
        search: {
          provider: 'local',
          options: {
            translations: {
              button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
              modal: {
                noResultsText: '没有找到相关内容',
                resetButtonTitle: '清除查询条件',
                footer: {
                  selectText: '选择',
                  navigateText: '切换',
                  closeText: '关闭'
                }
              }
            }
          }
        },
        outline: { label: '本页目录', level: [2, 3] },
        docFooter: { prev: '上一篇', next: '下一篇' },
        lastUpdated: { text: '最后更新于' },
        darkModeSwitchLabel: '外观',
        lightModeSwitchTitle: '切换到浅色模式',
        darkModeSwitchTitle: '切换到深色模式',
        sidebarMenuLabel: '菜单',
        returnToTopLabel: '回到顶部',
        langMenuLabel: '切换语言',
        notFound: {
          title: '页面不存在',
          quote: '你访问的页面已被移动或从未存在。',
          linkLabel: '回到首页'
        }
      }
    },
    en: {
      label: 'English',
      lang: 'en-US',
      link: '/en/',
      themeConfig: {
        nav: [
          { text: 'Guide', link: '/en/guide/getting-started' },
          { text: 'Reference', link: '/en/reference/options' },
          { text: 'Migration', link: '/en/migration/' },
          { text: 'Changelog', link: '/en/changelog' }
        ],
        sidebar: enSidebar,
        search: {
          provider: 'local',
          options: {
            translations: {
              button: {
                buttonText: 'Search docs',
                buttonAriaLabel: 'Search docs'
              },
              modal: {
                noResultsText: 'No results found',
                resetButtonTitle: 'Reset search',
                footer: {
                  selectText: 'to select',
                  navigateText: 'to navigate',
                  closeText: 'to close'
                }
              }
            }
          }
        },
        outline: { label: 'On this page', level: [2, 3] },
        lastUpdated: { text: 'Last updated' },
        notFound: {
          title: 'Page not found',
          quote:
            'The page you are looking for has been moved or never existed.',
          linkLabel: 'Back to home'
        }
      }
    }
  },
  themeConfig: {
    socialLinks: [
      {
        icon: 'github',
        link: 'https://github.com/onoxm/vite-plugin-auto-router'
      }
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'ono auto router'
    }
  }
})
