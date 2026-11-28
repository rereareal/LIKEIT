package main

import (
	"embed"
	"io/fs"
)

//go:embed all:embed/viewer
var embeddedViewerFS embed.FS

//go:embed embed/spec.md
var embeddedSpec string

func viewerFS() fs.FS {
	sub, err := fs.Sub(embeddedViewerFS, "embed/viewer")
	if err != nil {
		panic(err)
	}
	return sub
}
