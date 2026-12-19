# Remove "location /stylesheets/ { ... alias ...; }" blocks (and a comment line directly
# above them) from an nginx site config. Reads the config on stdin, writes it to stdout.
# Blocks without an alias directive are left alone. Used by deploy.sh.
function flush_pending() {
  if (pending_comment != "") {
    print pending_comment
    pending_comment = ""
  }
}

in_block {
  block = block $0 "\n"
  if ($0 ~ /\}/) {
    in_block = 0
    if (block !~ /alias[ \t]/) {
      flush_pending()
      printf "%s", block
    } else {
      pending_comment = ""
    }
    block = ""
  }
  next
}

/^[ \t]*location[ \t]+(\^~[ \t]+)?\/stylesheets\/?[ \t]*\{/ {
  in_block = 1
  block = $0 "\n"
  if ($0 ~ /\}[ \t]*$/) {
    in_block = 0
    if (block !~ /alias[ \t]/) {
      flush_pending()
      printf "%s", block
    } else {
      pending_comment = ""
    }
    block = ""
  }
  next
}

{
  flush_pending()
  if ($0 ~ /^[ \t]*#/) {
    pending_comment = $0
  } else {
    print
  }
}

END {
  flush_pending()
}
