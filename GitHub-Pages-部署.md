# GitHub Pages 部署步骤

目标：把网页发布成 `https://你的用户名.github.io/仓库名/`，手机和电脑都能打开，不花钱、不用服务器。

## 1. 新建仓库

1. 登录 GitHub。
2. 打开 https://github.com/new。
3. Repository name 填 `korean-learn-web`（可以换成别的）。
4. 选 **Public**。
5. 点 **Create repository**。

## 2. 上传文件

1. 把下载到的 zip 解压。
2. 进入解压后的文件夹，选中里面**所有文件和文件夹**（不是外层文件夹本身）。
3. 在 GitHub 新仓库页面点 **uploading an existing file**，把文件拖进去。
4. 确认根目录能看到 `index.html`、`app.js`、`sync.js`、`supabase-建表.sql` 等。
5. 点 **Commit changes**。

注意：`index.html` 必须在仓库根目录，不能多套一层文件夹。

## 3. 打开 Pages

1. 进入仓库 **Settings → Pages**。
2. **Build and deployment → Source** 选 **Deploy from a branch**。
3. Branch 选 **main**，目录选 **/ (root)**。
4. 点 **Save**。
5. 等 1–2 分钟，页面顶部会出现网址：`https://你的用户名.github.io/korean-learn-web/`。

## 4. 手机使用

1. 手机浏览器打开上面的网址。
2. 进入「我的 → 共享空间」，创建共享码。
3. 朋友打开同一个网址，输入共享码加入。
4. 手机浏览器菜单里选“添加到主屏幕”，以后像 App 一样打开。

## 5. 以后更新

改了文件后，在仓库里重新上传覆盖，GitHub Pages 会自动更新。若浏览器还显示旧页面，强制刷新或等几分钟。

## 注意

- 仓库是 Public，网页代码公开。Supabase 的 **Publishable key** 本来就可以公开；**Secret key** 绝对不要放进去。
- 共享空间的数据存在 Supabase 免费库，不在 GitHub 仓库里。
- GitHub Pages 在国内偶尔访问慢，但通常能打开；打不开可以换 Cloudflare Pages。
