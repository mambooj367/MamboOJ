export const toolColors=[
  ['newbie','Xám'],
  ['grandmaster','Đỏ'],
  ['master','Cam'],
  ['gold','Vàng mật ong'],
  ['lime','Xanh chanh'],
  ['pupil','Xanh lá'],
  ['specialist','Xanh ngọc'],
  ['sky','Xanh da trời'],
  ['expert','Xanh dương'],
  ['indigo','Chàm'],
  ['candidate','Tím'],
  ['rose','Hồng phấn'],
]

export const isCustomColor=color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)
