import { useParams } from '@onoxm/auto-router-preset-react/navigation'

export default () => {
  // 泛型传路径模式：参数键与类型由生成件推导，写错或多写都会编译报错
  const { id, uid } = useParams<'/user/[id]/[uid]'>()

  return (
    <h1>
      This is user id: {id} page has uid: {uid}
    </h1>
  )
}
