import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  formatPagesDir,
  getRelativePath,
  getRelativeProjectPath,
  normalizePathWithWindows
} from '../../plugin/src/utils/path'
import { isUnderDirectory } from '../../plugin/src/vite-plugin/createPlugin'

// ============================================================
// 测试：normalizePathWithWindows
// ============================================================

describe('utils/normalizePathWithWindows - Windows 路径分隔符转换', () => {
  it('应将反斜杠转换为正斜杠', () => {
    expect(normalizePathWithWindows('C:\\Users\\test\\file.ts')).toBe(
      'C:/Users/test/file.ts'
    )
  })

  it('应处理混合分隔符（同时包含 \\ 和 /）', () => {
    expect(normalizePathWithWindows('C:\\Users/test\\pages')).toBe(
      'C:/Users/test/pages'
    )
  })

  it('连续反斜杠应全部替换', () => {
    expect(normalizePathWithWindows('C:\\\\Users\\\\\\\\test')).toBe(
      'C://Users////test'
    )
  })

  it('只有正斜杠的路径应保持不变', () => {
    expect(normalizePathWithWindows('/home/user/project')).toBe(
      '/home/user/project'
    )
  })

  it('相对路径也应正确转换', () => {
    expect(normalizePathWithWindows('src\\pages\\home')).toBe('src/pages/home')
  })

  it('空字符串应保持为空', () => {
    expect(normalizePathWithWindows('')).toBe('')
  })

  it('Windows UNC 路径应正确转换', () => {
    expect(normalizePathWithWindows('\\\\server\\share\\file')).toBe(
      '//server/share/file'
    )
  })
})

// ============================================================
// 测试：formatPagesDir
// ============================================================

describe('utils/formatPagesDir - 页面目录路径格式化', () => {
  it('应移除前导 ./', () => {
    expect(formatPagesDir('./src/pages')).toBe('src/pages')
  })

  it('应移除前导 /', () => {
    expect(formatPagesDir('/src/pages')).toBe('src/pages')
  })

  it('应移除末尾 /', () => {
    expect(formatPagesDir('src/pages/')).toBe('src/pages')
  })

  it('应同时移除前导 ./ 和末尾 /', () => {
    expect(formatPagesDir('./src/pages/')).toBe('src/pages')
  })

  it('纯路径应保持不变', () => {
    expect(formatPagesDir('src/pages')).toBe('src/pages')
  })

  it('空字符串应保持为空', () => {
    expect(formatPagesDir('')).toBe('')
  })

  it('单级目录应正确处理', () => {
    expect(formatPagesDir('./pages')).toBe('pages')
  })
})

// ============================================================
// 测试：isUnderDirectory - Windows 路径兼容性
// ============================================================

describe('utils/isUnderDirectory - Windows 路径目录归属判断', () => {
  it('Windows 路径：文件在子目录内应返回 true', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src'
    const filePath = 'C:\\projects\\ono-auto-router\\src\\pages\\home.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(true)
  })

  it('Windows 路径：文件不在子目录内应返回 false', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src'
    const filePath = 'C:\\projects\\other-project\\src\\file.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(false)
  })

  it('Windows 路径：文件正好在 baseDir 根目录应返回 true', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src'
    const filePath = 'C:\\projects\\ono-auto-router\\src\\index.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(true)
  })

  it('Windows 路径：文件正好等于 baseDir 应返回 false', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src'
    const filePath = 'C:\\projects\\ono-auto-router\\src'
    expect(isUnderDirectory(filePath, baseDir)).toBe(false)
  })

  it('Windows 路径：在上级目录内应返回 false', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src\\pages'
    const filePath = 'C:\\projects\\ono-auto-router\\src\\index.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(false)
  })

  it('POSIX 路径：文件在子目录内应返回 true', () => {
    const baseDir = '/home/user/project/src'
    const filePath = '/home/user/project/src/pages/home.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(true)
  })

  it('POSIX 路径：文件不在子目录内应返回 false', () => {
    const baseDir = '/home/user/project/src'
    const filePath = '/home/user/other/src/file.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(false)
  })

  it('混合分隔符的路径也应正确处理', () => {
    // path.relative 会自动规范化
    const baseDir = 'C:\\projects\\ono-auto-router\\src'
    const filePath = 'C:/projects/ono-auto-router/src/pages/home.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(true)
  })

  it('深层嵌套子目录应返回 true', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src'
    const filePath =
      'C:\\projects\\ono-auto-router\\src\\pages\\user\\profile\\settings\\index.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(true)
  })

  it('兄弟目录应返回 false', () => {
    const baseDir = 'C:\\projects\\ono-auto-router\\src\\pages'
    const filePath = 'C:\\projects\\ono-auto-router\\src\\components\\button.ts'
    expect(isUnderDirectory(filePath, baseDir)).toBe(false)
  })
})

// ============================================================
// 测试：getRelativePath - Windows 路径
// ============================================================

describe('utils/getRelativePath - Windows 相对路径计算', () => {
  it('应从文件路径计算到目标文件的相对路径', () => {
    const projectRoot = 'C:\\fake\\project'
    const currentPath = path.join(
      projectRoot,
      'src',
      'pages',
      'home',
      'index.ts'
    )
    const targetPath = path.join(projectRoot, 'src', 'utils', 'helper.ts')

    const rel = getRelativePath(currentPath, targetPath)
    const normalized = rel.split(path.sep).join('/')

    expect(normalized).toBe('../../utils/helper.ts')
  })

  it('应从目录路径计算到目标文件的相对路径', () => {
    const projectRoot = 'C:\\fake\\project'
    const currentPath = path.join(projectRoot, 'src', 'pages', 'about')
    const targetPath = path.join(projectRoot, 'src', 'utils', 'helper.ts')

    const rel = getRelativePath(currentPath, targetPath)
    const normalized = rel.split(path.sep).join('/')

    expect(normalized).toBe('../../utils/helper.ts')
  })

  it('同目录下的相对路径', () => {
    const projectRoot = 'C:\\fake\\project'
    const currentPath = path.join(projectRoot, 'src', 'pages', 'index.ts')
    const targetPath = path.join(projectRoot, 'src', 'pages', 'helper.ts')

    const rel = getRelativePath(currentPath, targetPath)
    const normalized = rel.split(path.sep).join('/')

    expect(normalized).toBe('helper.ts')
  })
})

// ============================================================
// 测试：getRelativeProjectPath
// ============================================================

describe('utils/getRelativeProjectPath - 项目根相对路径', () => {
  it('Windows 路径：应返回 POSIX 风格的相对路径', () => {
    const projectRoot = 'C:\\fake\\project'
    const filePath = path.join(projectRoot, 'src', 'pages', 'home', 'index.ts')

    const result = getRelativeProjectPath(filePath, projectRoot)

    expect(result).not.toContain('\\')
    expect(result).toContain('/')
    expect(result).toBe('src/pages/home/index.ts')
  })

  it('POSIX 路径：应返回 POSIX 风格的相对路径', () => {
    const projectRoot = '/fake/project'
    const filePath = '/fake/project/src/pages/home/index.ts'

    const result = getRelativeProjectPath(filePath, projectRoot)

    expect(result).toBe('src/pages/home/index.ts')
  })

  it('项目根路径下的文件应直接返回', () => {
    const projectRoot = 'C:\\fake\\project'
    const filePath = path.join(projectRoot, 'config.ts')

    const result = getRelativeProjectPath(filePath, projectRoot)

    expect(result).toBe('config.ts')
  })
})

// ============================================================
// 测试：Windows 路径 + normalizePathWithWindows 组合使用
// ============================================================

describe('utils/路径工具 - Windows 场景综合测试', () => {
  it('getRelativePath + normalizePathWithWindows 应生成可用的 import 路径', () => {
    const projectRoot = 'C:\\projects\\my-app'
    const currentPath = path.join(
      projectRoot,
      'src',
      'pages',
      'home',
      'index.tsx'
    )
    const targetPath = path.join(projectRoot, 'src', 'utils', 'constants.ts')

    const relative = getRelativePath(currentPath, targetPath)
    const normalized = normalizePathWithWindows(relative)

    expect(normalized).not.toContain('\\')
    expect(normalized).toBe('../../utils/constants.ts')
  })

  it('Windows 反斜杠路径在 import 中必须转换为正斜杠', () => {
    // 这是一个非常重要的跨平台兼容性测试
    const windowsPath = '..\\..\\utils\\helper.ts'
    const normalized = normalizePathWithWindows(windowsPath)

    // 生成的 import 语句不能包含反斜杠
    const importStatement = `import { foo } from '${normalized}'`
    expect(importStatement).not.toContain('\\')
    expect(importStatement).toBe("import { foo } from '../../utils/helper.ts'")
  })

  it('深层嵌套页面应正确计算到 utils 的相对路径', () => {
    const projectRoot = 'C:\\projects\\my-app'
    const currentPath = path.join(
      projectRoot,
      'src',
      'pages',
      'user',
      'profile',
      'settings',
      'index.tsx'
    )
    const targetPath = path.join(projectRoot, 'src', 'utils', 'api.ts')

    const relative = getRelativePath(currentPath, targetPath)
    const normalized = normalizePathWithWindows(relative)

    expect(normalized).not.toContain('\\')
    // 从 settings 目录到 utils：settings → profile → user → pages → src → utils
    // 实际上是从 settings 目录到 utils，向上 4 层
    expect(normalized).toContain('..')
    expect(normalized.endsWith('utils/api.ts')).toBe(true)
  })
})
