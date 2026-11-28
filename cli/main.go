package main

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

const version = "0.1.0"

func defaultPort() int {
	if env := os.Getenv("PORT"); env != "" {
		if p, err := strconv.Atoi(env); err == nil && p > 0 {
			return p
		}
	}
	return 8000
}

func main() {
	args := os.Args[1:]
	if len(args) > 0 {
		switch args[0] {
		case "-h", "--help", "help":
			printHelp()
			return
		case "version", "--version", "-v":
			fmt.Printf("likeit v%s\n", version)
			return
		case "spec":
			fmt.Print(embeddedSpec)
			return
		case "check":
			os.Exit(handleCheckArgs(args[1:]))
		case "build":
			os.Exit(handleBuildArgs(args[1:]))
		case "serve":
			args = args[1:]
		}
	}

	os.Exit(handleServeArgs(args))
}

func handleServeArgs(args []string) int {
	dir := "./likeit"
	port := defaultPort()
	openFlag := true
	var deck string

	for i := 0; i < len(args); i++ {
		a := args[i]
		switch {
		case a == "-h" || a == "--help":
			printHelp()
			return 0
		case a == "--no-open":
			openFlag = false
		case a == "--dir" && i+1 < len(args):
			i++
			dir = args[i]
		case strings.HasPrefix(a, "--dir="):
			dir = strings.TrimPrefix(a, "--dir=")
		case a == "--port" && i+1 < len(args):
			i++
			if p, err := strconv.Atoi(args[i]); err == nil && p > 0 {
				port = p
			}
		case strings.HasPrefix(a, "--port="):
			if p, err := strconv.Atoi(strings.TrimPrefix(a, "--port=")); err == nil && p > 0 {
				port = p
			}
		case strings.HasPrefix(a, "-"):
			fmt.Fprintf(os.Stderr, "不认识的参数：%s（使用 --help 查看用法）\n", a)
			return 1
		default:
			deck = a
		}
	}

	return runServe(dir, deck, port, openFlag)
}

func handleCheckArgs(args []string) int {
	dir := "./likeit"
	var target string

	for i := 0; i < len(args); i++ {
		a := args[i]
		switch {
		case a == "-h" || a == "--help":
			printHelp()
			return 0
		case a == "--dir" && i+1 < len(args):
			i++
			dir = args[i]
		case strings.HasPrefix(a, "--dir="):
			dir = strings.TrimPrefix(a, "--dir=")
		case strings.HasPrefix(a, "-"):
			fmt.Fprintf(os.Stderr, "不认识的参数：%s\n", a)
			return 1
		default:
			target = a
		}
	}

	return runCheck(target, dir)
}

func handleBuildArgs(args []string) int {
	var input, output string
	for i := 0; i < len(args); i++ {
		a := args[i]
		switch {
		case a == "-h" || a == "--help":
			printHelp()
			return 0
		case (a == "-o" || a == "--output") && i+1 < len(args):
			i++
			output = args[i]
		case strings.HasPrefix(a, "--output="):
			output = strings.TrimPrefix(a, "--output=")
		case strings.HasPrefix(a, "-"):
			fmt.Fprintf(os.Stderr, "不认识的参数：%s\n", a)
			return 1
		default:
			input = a
		}
	}

	if input == "" {
		fmt.Fprintln(os.Stderr, "用法：likeit build <文件.likeit.md> [-o 输出.html]")
		return 1
	}

	return runBuild(input, output)
}
